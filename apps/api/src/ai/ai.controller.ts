import {
  BadRequestException, Body, Controller, Get, HttpException, Post, Put, Req, UseGuards,
} from '@nestjs/common';
import { AdminGuard, JwtGuard } from '../auth/auth.guard';
import { pool, q } from '../db';
import { AI_DISABLED_TEXT, AiService, ChatMessage, LlmConfig } from './ai.service';

const MODES = ['ask', 'hint', 'explain_error', 'review'] as const;
type AskMode = (typeof MODES)[number];

const MAX_QUESTION = 1000;
const MAX_CODE = 8 * 1024;
const MAX_CONSOLE = 2 * 1024;
const MAX_HISTORY_TURNS = 6;

// Per-user in-memory rate limit: 10/min and 100/day (rolling windows).
// Single-instance deployment, same approach as auth rate limiting.
const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * 60_000;
const PER_MINUTE = 10;
const PER_DAY = 100;
const askTimestamps = new Map<string, number[]>();

function checkAskRate(userId: string) {
  const now = Date.now();
  const kept = (askTimestamps.get(userId) || []).filter((t) => now - t < DAY_MS);
  if (kept.filter((t) => now - t < MINUTE_MS).length >= PER_MINUTE) {
    askTimestamps.set(userId, kept);
    throw new HttpException('提问太频繁了，请等一分钟再问（每分钟最多 10 次）', 429);
  }
  if (kept.length >= PER_DAY) {
    askTimestamps.set(userId, kept);
    throw new HttpException('今天的 AI 提问次数已用完（每天最多 100 次），明天再来吧', 429);
  }
  kept.push(now);
  askTimestamps.set(userId, kept);
  if (askTimestamps.size > 5000) {
    for (const [k, v] of askTimestamps) {
      if (!v.some((t) => now - t < DAY_MS)) askTimestamps.delete(k);
    }
  }
}

function asTrimmedString(v: any, field: string): string {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') throw new BadRequestException(`${field} 必须是字符串`);
  return v.trim();
}

function truncate(text: string, max: number, label: string): string {
  return text.length > max ? `${text.slice(0, max)}\n…（${label}过长，已截断）` : text;
}

const MODE_INSTRUCTION: Record<AskMode, string> = {
  ask: '学生自由提问。结合上下文直接解答疑问，启发式引导，不要替他把整道题做完。',
  hint: '学生想要思路提示。给分步提示：先点出关键概念和第一步该做什么，再留一个小问题让他自己想；不要给完整代码。',
  explain_error: '学生遇到了报错或判题未通过。结合代码和控制台输出，指出最可能的原因（具体到行或片段），解释为什么，并给修改方向；不要直接贴改好的完整代码。',
  review: '学生请你点评代码。指出做得好的地方、潜在 bug、边界情况和可读性问题，按重要程度排序；不要整段重写。',
};

const MODE_DEFAULT_QUESTION: Record<Exclude<AskMode, 'ask'>, string> = {
  hint: '请给我这道题的思路提示，先不要给完整答案。',
  explain_error: '我的代码运行/判题出错了，请帮我分析原因。',
  review: '请点评一下我的代码。',
};

@Controller('ai')
@UseGuards(JwtGuard)
export class AiController {
  constructor(private ai: AiService) {}

  @Get('status')
  async status() {
    return this.ai.status();
  }

  @Post('ask')
  async ask(@Req() req: any, @Body() b: any) {
    b = b || {};
    const mode: AskMode = b.mode === undefined ? 'ask' : b.mode;
    if (!MODES.includes(mode)) throw new BadRequestException('mode 必须是 ask / hint / explain_error / review');
    let question = asTrimmedString(b.question, 'question').slice(0, MAX_QUESTION);
    if (!question) {
      if (mode === 'ask') throw new BadRequestException('问题不能为空');
      question = MODE_DEFAULT_QUESTION[mode];
    }
    const lessonSlug = asTrimmedString(b.lesson_slug, 'lesson_slug').slice(0, 100);
    const problemSlug = asTrimmedString(b.problem_slug, 'problem_slug').slice(0, 100);
    const code = truncate(asTrimmedString(b.code, 'code'), MAX_CODE, '代码');
    const consoleOutput = truncate(asTrimmedString(b.console_output, 'console_output'), MAX_CONSOLE, '控制台输出');

    // Disabled: friendly notice, no quota burned, no DB work.
    if (!(await this.ai.enabled())) return { answer: AI_DISABLED_TEXT, enabled: false };

    checkAskRate(req.user.id);

    // Context comes from DB by slug — never trust client-supplied
    // statement/body text (prompt injection / answer-key leakage).
    // solution_code and test_cases are deliberately never selected.
    const context: string[] = [];
    if (lessonSlug) {
      const lesson = (await q(
        `SELECT l.title, l.body_md, ch.title AS chapter_title,
                c.title AS course_title, c.level AS course_level
         FROM lessons l
         JOIN chapters ch ON ch.id = l.chapter_id
         JOIN courses c ON c.id = ch.course_id
         WHERE l.slug = $1 LIMIT 1`, [lessonSlug])).rows[0];
      if (lesson) {
        context.push(
          `当前课时：${lesson.course_title}（Lv.${lesson.course_level}）· ${lesson.chapter_title} · ${lesson.title}`,
          `课时讲解摘要：\n${truncate(lesson.body_md || '', 1500, '讲解')}`,
        );
      }
    }
    if (problemSlug) {
      const problem = (await q(
        'SELECT title, type, difficulty, statement_md FROM problems WHERE slug = $1',
        [problemSlug])).rows[0];
      if (problem) {
        context.push(
          `当前练习题：${problem.title}（题型 ${problem.type}，难度 ${problem.difficulty}/5）`,
          `题面：\n${truncate(problem.statement_md || '', 3000, '题面')}`,
        );
      }
    }
    if (code) context.push(`学生当前代码：\n\`\`\`cpp\n${code}\n\`\`\``);
    if (consoleOutput) context.push(`控制台 / 判题结果：\n\`\`\`\n${consoleOutput}\n\`\`\``);

    const history: ChatMessage[] = Array.isArray(b.history)
      ? b.history
          .filter((m: any) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
          .slice(-MAX_HISTORY_TURNS)
          .map((m: any) => ({ role: m.role, content: m.content.slice(0, MAX_QUESTION) }))
      : [];

    const userContent = [
      `【模式】${MODE_INSTRUCTION[mode]}`,
      ...(context.length ? ['【上下文】', ...context] : []),
      `【学生的问题】${question}`,
    ].join('\n\n');

    const answer = await this.ai.chat([...history, { role: 'user', content: userContent }]);
    return { answer, enabled: true };
  }
}

/** Mask for admin display: prefix hint + last 4, never the full key. */
function maskKey(key: string): string {
  if (!key) return '';
  const tail = key.slice(-4);
  return key.startsWith('sk-') ? `sk-…${tail}` : `…${tail}`;
}

function validateApiUrl(url: string): string {
  if (!url) return '';
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new BadRequestException('API URL 格式不正确，应为完整的 https://…/chat/completions 地址');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')
    throw new BadRequestException('API URL 必须以 http:// 或 https:// 开头');
  return url;
}

/**
 * Admin AI config. The API key is write-only over HTTP: GET returns only
 * hasKey + mask, PUT with a blank key keeps the stored one. Stored in
 * app_settings (plaintext in DB — same trust level as .env; DB access
 * implies key access, keep DB credentials tight).
 */
@Controller('admin/ai-config')
@UseGuards(AdminGuard)
export class AiAdminController {
  constructor(private ai: AiService) {}

  private async publicConfig(cfg?: LlmConfig) {
    const c = cfg || (await this.ai.config());
    return {
      enabled: c.enabled,
      apiUrl: c.apiUrl,
      model: c.model,
      hasKey: !!c.apiKey,
      keyMask: maskKey(c.apiKey),
      source: c.source,
    };
  }

  @Get()
  async get() {
    return this.publicConfig();
  }

  @Put()
  async put(@Body() b: any) {
    b = b || {};
    if (typeof b.enabled !== 'boolean') throw new BadRequestException('enabled 必须是布尔值');
    const apiUrl = validateApiUrl(asTrimmedString(b.apiUrl, 'apiUrl').slice(0, 500));
    const model = asTrimmedString(b.model, 'model').slice(0, 200);
    const apiKey = asTrimmedString(b.apiKey, 'apiKey').slice(0, 500);
    if (b.enabled && !apiUrl) throw new BadRequestException('启用 AI 教师前请先填写 API URL');

    const entries: [string, string][] = [
      ['llm_enabled', b.enabled ? 'true' : 'false'],
      ['llm_api_url', apiUrl],
      ['llm_model', model],
    ];
    // Blank key = keep the stored one (the form never receives it back).
    if (apiKey) entries.push(['llm_api_key', apiKey]);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const [key, value] of entries) {
        await client.query(
          `INSERT INTO app_settings (key, value, updated_at) VALUES ($1, $2, now())
           ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
          [key, value]);
      }
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
    this.ai.invalidateConfig();
    return this.publicConfig();
  }

  /**
   * Test with form values when provided (blank key = stored key), so the
   * admin can verify before saving/enabling. Reply is truncated; the key
   * never appears in the response or logs.
   */
  @Post('test')
  async test(@Body() b: any) {
    b = b || {};
    const saved = await this.ai.config();
    const cfg: LlmConfig = {
      enabled: true, // test runs regardless of the on/off switch
      apiUrl: validateApiUrl(asTrimmedString(b.apiUrl, 'apiUrl').slice(0, 500)) || saved.apiUrl,
      model: asTrimmedString(b.model, 'model').slice(0, 200) || saved.model,
      apiKey: asTrimmedString(b.apiKey, 'apiKey').slice(0, 500) || saved.apiKey,
      source: saved.source,
    };
    if (!cfg.apiUrl) throw new BadRequestException('请先填写 API URL 再测试连接');
    const reply = await this.ai.chatWithConfig(cfg, [
      { role: 'user', content: '这是一次连接测试。请只回复：连接成功' },
    ]);
    return { ok: true, model: cfg.model || undefined, reply: reply.slice(0, 200) };
  }
}
