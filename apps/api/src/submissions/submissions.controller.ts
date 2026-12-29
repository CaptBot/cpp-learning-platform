import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, Req, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../auth/auth.guard';
import { AiService } from '../ai/ai.service';
import { q } from '../db';
import { isUuid } from '../common/logic';

const MAX_CODE_LENGTH = 100 * 1024; // 100KB of source is plenty

@Controller('submissions')
@UseGuards(JwtGuard)
export class SubmissionsController {
  constructor(private ai: AiService) {}

  @Post()
  async create(@Req() req: any, @Body() b: any) {
    b = b || {};
    if (typeof b.code !== 'string' || !b.code.trim()) throw new BadRequestException('code 不能为空');
    if (b.code.length > MAX_CODE_LENGTH) throw new BadRequestException('code 过长（上限 100KB）');
    const mode = b.mode === undefined ? 'judge' : b.mode;
    if (mode !== 'run' && mode !== 'judge') throw new BadRequestException('mode 必须是 run 或 judge');

    let problemId: string | null = null;
    if (mode === 'judge') {
      // Judge mode must target a real problem with test cases; otherwise the
      // submission could "pass" against zero cases.
      if (!isUuid(b.problem_id)) throw new BadRequestException('判题模式必须提供有效的 problem_id');
      const prob = (await q(
        `SELECT p.id, (SELECT COUNT(*)::int FROM test_cases tc WHERE tc.problem_id = p.id) AS case_count
         FROM problems p WHERE p.id=$1`, [b.problem_id])).rows[0];
      if (!prob) throw new BadRequestException('题目不存在');
      if (prob.case_count === 0) throw new BadRequestException('该题目暂无测试用例，无法判题');
      problemId = prob.id;
    } else if (b.problem_id !== undefined && b.problem_id !== null && b.problem_id !== '') {
      if (!isUuid(b.problem_id)) throw new BadRequestException('problem_id 不合法');
      const prob = (await q('SELECT id FROM problems WHERE id=$1', [b.problem_id])).rows[0];
      if (!prob) throw new BadRequestException('题目不存在');
      problemId = prob.id;
    }

    let lessonId: string | null = null;
    if (b.lesson_id !== undefined && b.lesson_id !== null && b.lesson_id !== '') {
      if (!isUuid(b.lesson_id)) throw new BadRequestException('lesson_id 不合法');
      const lesson = (await q('SELECT id FROM lessons WHERE id=$1', [b.lesson_id])).rows[0];
      if (!lesson) throw new BadRequestException('课时不存在');
      lessonId = lesson.id;
    }

    const { rows } = await q(
      `INSERT INTO submissions (user_id,problem_id,lesson_id,code,mode) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [req.user.id, problemId, lessonId, b.code, mode]);
    return rows[0];
  }

  /** Own submission or 404 — never reveal whether someone else's exists. */
  private async ownSubmission(userId: string, id: string) {
    if (!isUuid(id)) throw new NotFoundException('提交不存在');
    const sub = (await q('SELECT * FROM submissions WHERE id=$1 AND user_id=$2', [id, userId])).rows[0];
    if (!sub) throw new NotFoundException('提交不存在');
    return sub;
  }

  @Get(':id')
  async get(@Req() req: any, @Param('id') id: string) {
    const sub = await this.ownSubmission(req.user.id, id);
    sub.results = (await q('SELECT * FROM judge_results WHERE submission_id=$1 ORDER BY created_at', [id])).rows;
    return sub;
  }

  @Get()
  async list(@Req() req: any) {
    return (await q(`SELECT s.*, p.title AS problem_title FROM submissions s LEFT JOIN problems p ON p.id=s.problem_id WHERE s.user_id=$1 ORDER BY s.created_at DESC LIMIT 50`, [req.user.id])).rows;
  }

  @Post(':id/ai-hint')
  async aiHint(@Req() req: any, @Param('id') id: string) {
    // Statement and code come from DB, never the request body (a client could
    // otherwise inject arbitrary prompts / read hints for others' work).
    const sub = await this.ownSubmission(req.user.id, id);
    let statement = '（自由运行，无对应题目）';
    if (sub.problem_id) {
      const prob = (await q('SELECT title, statement_md FROM problems WHERE id=$1', [sub.problem_id])).rows[0];
      if (prob) statement = `${prob.title}\n${prob.statement_md}`;
    }
    return { hint: await this.ai.hint(`C++ 学习提示。题目：${statement}\n学生代码：\n${sub.code}\n请给出分级提示，不要直接给完整答案。`) };
  }
}
