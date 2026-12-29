import { Pool } from 'pg';
export const pool = new Pool({ connectionString: process.env.DATABASE_URL });
export const q = (text: string, params: any[] = []) => pool.query(text, params);

/**
 * Idempotent startup migration for existing deployments (schema.sql initdb
 * only runs on a fresh volume). Safe to run on every boot.
 */
export async function migrate(retries = 5): Promise<void> {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await q('ALTER TABLE problems ADD COLUMN IF NOT EXISTS sort_order INT NOT NULL DEFAULT 0');
      // Judge worker stamps started_at on claim; stale 'running' rows are
      // reclaimed to 'queued' based on it.
      await q('ALTER TABLE submissions ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ');
      await q(`CREATE TABLE IF NOT EXISTS study_checkins (
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        checkin_date DATE NOT NULL,
        source TEXT NOT NULL DEFAULT 'manual',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (user_id, checkin_date)
      )`);
      await q(`CREATE TABLE IF NOT EXISTS activation_codes (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        code TEXT UNIQUE NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        created_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        used_by UUID REFERENCES users(id) ON DELETE SET NULL,
        used_at TIMESTAMPTZ
      )`);
      await q(`CREATE TABLE IF NOT EXISTS xp_events (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        amount INT NOT NULL,
        source TEXT NOT NULL,
        detail TEXT NOT NULL DEFAULT '',
        balance_after INT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`);
      await q('CREATE INDEX IF NOT EXISTS idx_xp_events_user_created ON xp_events(user_id, created_at DESC)');
      // Admin-managed key/value settings (AI teacher config lives here so
      // the admin can paste an API key in the web UI instead of editing .env).
      await q(`CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL DEFAULT '',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`);
      // One-time legacy backfill: users who already had XP before xp_events
      // existed get a single 历史经验 row. The NOT EXISTS guard makes this
      // idempotent across restarts (never duplicates, never re-adds after
      // real events exist).
      await q(`INSERT INTO xp_events (user_id, amount, source, detail, balance_after)
        SELECT u.id, u.xp, 'legacy', '历史经验', u.xp FROM users u
        WHERE u.xp > 0 AND NOT EXISTS (SELECT 1 FROM xp_events e WHERE e.user_id = u.id)`);
      // Level curve: Lv.1 start, 100 XP/level, cap 100. Recompute for all.
      await q('UPDATE users SET level = LEAST(100, GREATEST(1, xp / 100 + 1))');
      // Backfill problem order by slug only when nothing has been ordered yet.
      const { rows } = await q('SELECT COUNT(*)::int AS n FROM problems WHERE sort_order <> 0');
      if (rows[0].n === 0) {
        await q(`UPDATE problems p SET sort_order = sub.rn
          FROM (SELECT id, (ROW_NUMBER() OVER (ORDER BY slug) - 1)::int AS rn FROM problems) sub
          WHERE p.id = sub.id`);
      }
      console.log('migrate: ok');
      return;
    } catch (e) {
      console.error(`migrate attempt ${attempt}/${retries} failed:`, (e as Error).message);
      if (attempt === retries) {
        console.error('migrate: giving up, API continues (new features may error until DB is ready)');
        return;
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}
