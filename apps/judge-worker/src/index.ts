import { Pool } from 'pg';
import { judgeCode, JudgeOutcome } from './judge';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const POLL_MS = 2000;
const STALE_RUNNING_MINUTES = 5;
const RECLAIM_EVERY_MS = 30_000;

/**
 * Worker cannot depend on API code, so it applies its own idempotent column
 * migration (schema.sql / API migrate add the same column).
 */
async function ensureSchema() {
  await pool.query('ALTER TABLE submissions ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ');
  // Worker may start before the API migrate() that normally creates these;
  // AC auto-completion writes to all three, so ensure they exist here too.
  await pool.query(`CREATE TABLE IF NOT EXISTS learning_progress (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lesson_id UUID NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    completed BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, lesson_id)
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS study_checkins (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    checkin_date DATE NOT NULL,
    source TEXT NOT NULL DEFAULT 'manual',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, checkin_date)
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS xp_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    amount INT NOT NULL,
    source TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    balance_after INT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`);
  await pool.query('CREATE INDEX IF NOT EXISTS idx_xp_events_user_created ON xp_events(user_id, created_at DESC)');
}

/**
 * Judge AC auto-completes the lesson and awards +10 XP exactly once:
 * the conditional upsert only RETURNs on insert or false->true flip, so
 * repeat ACs (or a prior manual completion) never re-award. Runs inside
 * writeOutcome's transaction — verdict, progress, XP ledger and check-in
 * land together or not at all. Run mode and non-AC verdicts never award.
 */
async function autoCompleteOnAc(client: any, sub: any) {
  let lessonId: string | null = sub.lesson_id || null;
  if (!lessonId && sub.problem_id) {
    const r = await client.query('SELECT lesson_id FROM problems WHERE id=$1', [sub.problem_id]);
    lessonId = r.rows[0]?.lesson_id || null;
  }
  if (!lessonId || !sub.user_id) return; // no lesson attached: nothing to complete
  const lesson = (await client.query('SELECT id, title, slug FROM lessons WHERE id=$1', [lessonId])).rows[0];
  if (!lesson) return;
  const { rows } = await client.query(
    `INSERT INTO learning_progress (user_id,lesson_id,completed) VALUES ($1,$2,true)
     ON CONFLICT (user_id,lesson_id) DO UPDATE SET completed=true, updated_at=now()
     WHERE learning_progress.completed = false
     RETURNING completed`,
    [sub.user_id, lessonId]);
  if (!rows.length) return; // already completed: no duplicate XP
  const upd = await client.query(
    `UPDATE users SET xp=xp+10, level=LEAST(100, GREATEST(1, (xp+10)/100 + 1))
     WHERE id=$1 RETURNING xp`, [sub.user_id]);
  if (!upd.rows.length) return;
  await client.query(
    `INSERT INTO xp_events (user_id, amount, source, detail, balance_after)
     VALUES ($1, 10, 'lesson_complete', $2, $3)`,
    [sub.user_id, lesson.title || lesson.slug, upd.rows[0].xp]);
  await client.query(
    `INSERT INTO study_checkins (user_id, checkin_date, source)
     VALUES ($1, (now() AT TIME ZONE 'Asia/Shanghai')::date, 'complete')
     ON CONFLICT (user_id, checkin_date) DO NOTHING`, [sub.user_id]);
}

/**
 * A worker that died mid-judge leaves submissions in 'running' forever.
 * Reset ones running too long back to 'queued' (legacy rows without
 * started_at fall back to created_at). Runs at startup and periodically.
 */
async function reclaimStale() {
  const { rowCount } = await pool.query(
    `UPDATE submissions SET status='queued', started_at=NULL
     WHERE status='running'
       AND COALESCE(started_at, created_at) < now() - ($1 || ' minutes')::interval`,
    [String(STALE_RUNNING_MINUTES)]);
  if (rowCount) console.log(`reclaimed ${rowCount} stale running submission(s) -> queued`);
}

/**
 * Persist the outcome atomically: delete old results, insert new ones, and
 * only then flip status — a reader never sees done-without-results or a mix
 * of old and new rows. ERR verdict lands as status='error', else 'done'.
 */
async function writeOutcome(sub: any, cases: { id: string | null }[], outcome: JudgeOutcome) {
  const subId = sub.id;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM judge_results WHERE submission_id=$1', [subId]);
    for (let i = 0; i < outcome.results.length; i++) {
      const r = outcome.results[i];
      await client.query(
        `INSERT INTO judge_results (submission_id, test_case_id, passed, stdout, stderr, exit_code, time_ms) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [subId, cases[i]?.id ?? null, r.passed, r.stdout, r.stderr, r.exit_code, r.time_ms]);
    }
    // CE/ERR with no per-case rows still needs the explanation visible.
    if (!outcome.results.length && outcome.compile_stderr) {
      await client.query(
        `INSERT INTO judge_results (submission_id, passed, stdout, stderr, exit_code, time_ms) VALUES ($1,false,'',$2,1,0)`,
        [subId, outcome.compile_stderr]);
    }
    await client.query(
      `UPDATE submissions SET status=$2, verdict=$3 WHERE id=$1`,
      [subId, outcome.verdict === 'ERR' ? 'error' : 'done', outcome.verdict]);
    if (sub.mode === 'judge' && outcome.verdict === 'AC') {
      await autoCompleteOnAc(client, sub);
    }
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw e;
  } finally {
    client.release();
  }
}

async function tick() {
  const client = await pool.connect();
  let sub: any;
  try {
    await client.query('BEGIN');
    // Claim one queued submission (row lock prevents double-claim).
    const { rows } = await client.query(
      `SELECT id, code, mode, problem_id, user_id, lesson_id FROM submissions WHERE status='queued' ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED`);
    if (!rows.length) { await client.query('COMMIT'); return; }
    sub = rows[0];
    await client.query(`UPDATE submissions SET status='running', started_at=now() WHERE id=$1`, [sub.id]);
    await client.query('COMMIT');
  } catch (e) {
    try { await client.query('ROLLBACK'); } catch { /* noop */ }
    throw e;
  } finally { client.release(); }

  // Load test cases (run mode: one synthetic empty-stdin case; judge mode
  // with zero cases yields verdict ERR / status error, never AC).
  const cases = sub.mode === 'judge'
    ? (await pool.query(`SELECT id, stdin, expected_stdout FROM test_cases WHERE problem_id=$1 ORDER BY sort_order`, [sub.problem_id])).rows
    : [{ id: null, stdin: '', expected_stdout: '' }];
  let outcome: JudgeOutcome;
  try {
    outcome = await judgeCode(sub.code, cases, sub.mode === 'run' ? 'run' : 'judge');
  } catch (e) {
    // Judging itself blew up (tmp dir, spawn, ...): record error instead of
    // leaving the row 'running' to be reclaimed and retried forever.
    console.error(`judge ${sub.id} crashed`, e);
    outcome = { verdict: 'ERR', compile_stderr: '判题内部错误，请重试', results: [] };
  }
  // If this write fails the row stays 'running' and stale-reclaim retries it.
  await writeOutcome(sub, cases, outcome);
  console.log(`judged ${sub.id} -> ${outcome.verdict}`);
}

// Mutex: a slow judge run must not overlap the next poll (double-claim is
// prevented by SKIP LOCKED, but overlapping ticks would still pile up).
let ticking = false;
let lastReclaim = 0;
async function poll() {
  if (ticking) return;
  ticking = true;
  try {
    if (Date.now() - lastReclaim >= RECLAIM_EVERY_MS) {
      lastReclaim = Date.now();
      await reclaimStale();
    }
    await tick();
  } catch (e) {
    console.error('judge tick failed', e);
  } finally {
    ticking = false;
  }
}

async function main() {
  await ensureSchema();
  await reclaimStale();
  lastReclaim = Date.now();
  console.log('judge-worker polling every 2s');
  setInterval(() => { poll().catch(console.error); }, POLL_MS);
  await poll();
}
main().catch((e) => { console.error('judge-worker failed to start', e); process.exit(1); });
