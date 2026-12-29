// Pure helpers (no DB / framework deps) so they can be unit-tested from dist/.

export function isValidDateStr(s: any): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function addDaysStr(dateStr: string, days: number): string {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function todayStr(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/**
 * Business "today" for study check-ins is Asia/Shanghai, regardless of the
 * server timezone (containers run UTC) or the client's clock.
 * en-CA formats as YYYY-MM-DD.
 */
export function shanghaiTodayStr(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** 'YYYY-MM' with a real month 01-12. */
export function isValidMonthStr(s: any): s is string {
  return typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
}

/** Consecutive checked days ending today, or ending yesterday if today not yet checked. */
export function calcStreak(dates: Iterable<string>, today: string): number {
  const set = dates instanceof Set ? dates : new Set(dates);
  let cursor: string;
  if (set.has(today)) cursor = today;
  else if (set.has(addDaysStr(today, -1))) cursor = addDaysStr(today, -1);
  else return 0;
  let streak = 0;
  while (set.has(cursor)) {
    streak += 1;
    cursor = addDaysStr(cursor, -1);
  }
  return streak;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(s: any): s is string {
  return typeof s === 'string' && UUID_RE.test(s);
}

export interface ImportProblem {
  slug: string;
  title: string;
  type: 'fill' | 'fix' | 'code';
  difficulty: number;
  statement_md: string;
  starter_code: string;
  // null = not provided in the import file: keep the existing value on update.
  solution_code: string | null;
  lesson_slug: string | null;
  test_cases?: { stdin: string; expected_stdout: string }[];
}

export const MAX_IMPORT_PROBLEMS = 200;

/**
 * Validate an import payload: either an array of problems or { problems: [...] }.
 * Returns normalized valid problems plus per-item failures; `fatal` is set when
 * the payload shape itself is unusable (not an array, empty, or over the cap).
 */
export function validateImportProblems(input: any): {
  valid: ImportProblem[];
  failed: { slug: string; error: string }[];
  fatal?: string;
} {
  const list = Array.isArray(input) ? input : input?.problems;
  if (!Array.isArray(list)) return { valid: [], failed: [], fatal: '格式错误：需要题目数组，或 { "problems": [...] }' };
  if (list.length === 0) return { valid: [], failed: [], fatal: '没有可导入的题目（数组为空）' };
  if (list.length > MAX_IMPORT_PROBLEMS)
    return { valid: [], failed: [], fatal: `题目数量 ${list.length} 超过上限 ${MAX_IMPORT_PROBLEMS}` };

  const valid: ImportProblem[] = [];
  const failed: { slug: string; error: string }[] = [];
  const seen = new Set<string>();

  list.forEach((raw: any, i: number) => {
    const slugForError = typeof raw?.slug === 'string' && raw.slug ? raw.slug : `#${i + 1}`;
    const fail = (error: string) => failed.push({ slug: slugForError, error });
    if (!raw || typeof raw !== 'object') return fail('不是对象');
    if (typeof raw.slug !== 'string' || !/^[a-z0-9][a-z0-9-_]*$/i.test(raw.slug))
      return fail('slug 缺失或不合法（字母/数字开头，可含 - _）');
    if (seen.has(raw.slug)) return fail('slug 在文件内重复');
    seen.add(raw.slug);
    if (typeof raw.title !== 'string' || !raw.title.trim()) return fail('title 缺失');
    if (!['fill', 'fix', 'code'].includes(raw.type)) return fail('type 必须是 fill / fix / code');
    const difficulty = raw.difficulty === undefined ? 1 : raw.difficulty;
    if (!Number.isInteger(difficulty) || difficulty < 1 || difficulty > 5) return fail('difficulty 必须是 1-5 的整数');
    if (typeof raw.statement_md !== 'string' || !raw.statement_md.trim()) return fail('statement_md 缺失');
    for (const k of ['starter_code', 'solution_code']) {
      if (raw[k] !== undefined && typeof raw[k] !== 'string') return fail(`${k} 必须是字符串`);
    }
    if (raw.lesson_slug !== undefined && raw.lesson_slug !== null && typeof raw.lesson_slug !== 'string')
      return fail('lesson_slug 必须是字符串');

    let testCases: ImportProblem['test_cases'];
    if (raw.test_cases !== undefined) {
      if (!Array.isArray(raw.test_cases)) return fail('test_cases 必须是数组');
      if (raw.test_cases.length > 50) return fail('test_cases 超过 50 组');
      testCases = [];
      for (const tc of raw.test_cases) {
        if (!tc || typeof tc.expected_stdout !== 'string') return fail('test_cases 每项需要字符串 expected_stdout');
        if (tc.stdin !== undefined && typeof tc.stdin !== 'string') return fail('test_cases.stdin 必须是字符串');
        testCases.push({ stdin: tc.stdin || '', expected_stdout: tc.expected_stdout });
      }
    }

    valid.push({
      slug: raw.slug,
      title: raw.title.trim(),
      type: raw.type,
      difficulty,
      statement_md: raw.statement_md,
      starter_code: raw.starter_code || '',
      solution_code: raw.solution_code !== undefined ? raw.solution_code : null,
      lesson_slug: raw.lesson_slug || null,
      ...(testCases !== undefined ? { test_cases: testCases } : {}),
    });
  });

  return { valid, failed };
}

// ---- Activation codes (one code = one account, admin-issued) ----
// Format CPP-XXXX-XXXX-XXXX; alphabet excludes look-alikes I/L/O/0/1.
export const ACTIVATION_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function generateActivationCode(rand: () => number = Math.random): string {
  const pick = () => ACTIVATION_ALPHABET[Math.floor(rand() * ACTIVATION_ALPHABET.length)];
  const group = () => Array.from({ length: 4 }, pick).join('');
  return `CPP-${group()}-${group()}-${group()}`;
}

/** Accept pasted variants (lowercase, missing dashes/prefix, spaces). */
export function normalizeActivationCode(raw: any): string | null {
  if (typeof raw !== 'string') return null;
  let s = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (s.startsWith('CPP')) s = s.slice(3);
  if (!/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{12}$/.test(s)) return null;
  return `CPP-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
}

// ---- Levels: start at Lv.1, 100 XP per level, cap Lv.100 (9900 XP) ----
// XP keeps accumulating past the cap; only the level stops rising.
export const XP_PER_LEVEL = 100;
export const MAX_LEVEL = 100;

export interface LevelInfo {
  level: number;
  xp: number;
  /** XP earned inside the current level (0-99; 100 when maxed, bar full). */
  xpInLevel: number;
  /** XP needed to clear the current level; null at max level. */
  xpForNextLevel: number | null;
  /** XP still needed for the next level; 0 at max level. */
  xpToNextLevel: number;
  /** 0-100 progress inside the current level; 100 at max level. */
  progressPercent: number;
}

export function levelInfo(xpInput: any): LevelInfo {
  const xp = Number.isFinite(Number(xpInput)) ? Math.max(0, Math.floor(Number(xpInput))) : 0;
  const level = Math.min(MAX_LEVEL, Math.floor(xp / XP_PER_LEVEL) + 1);
  if (level >= MAX_LEVEL) {
    return { level, xp, xpInLevel: XP_PER_LEVEL, xpForNextLevel: null, xpToNextLevel: 0, progressPercent: 100 };
  }
  const xpInLevel = xp % XP_PER_LEVEL;
  return {
    level,
    xp,
    xpInLevel,
    xpForNextLevel: XP_PER_LEVEL,
    xpToNextLevel: XP_PER_LEVEL - xpInLevel,
    progressPercent: xpInLevel,
  };
}
