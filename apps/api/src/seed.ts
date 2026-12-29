import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import * as bcrypt from 'bcryptjs';
import { q } from './db';

// Seeds content/*.json + admin on first boot. Fill-only: rows that already
// exist are never overwritten, so admin edits survive restarts; a fresh DB
// still gets the full seed.
export async function seed() {
  if (process.env.ADMIN_PASSWORD) {
    const hash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 10);
    // Existing admin keeps its current password (changed via admin UI).
    await q(`INSERT INTO users (email,password_hash,nickname,role,level) VALUES ('admin@cpp.local',$1,'Admin','admin',1) ON CONFLICT (email) DO NOTHING`, [hash]);
  } else {
    console.warn('seed: ADMIN_PASSWORD not set, skipping admin account creation (set it to create admin@cpp.local)');
  }
  const roots = [process.env.CONTENT_DIR, join(__dirname, '..', '..', '..', 'content'), join(__dirname, '..', 'content'), join(process.cwd(), 'content')].filter(Boolean) as string[];
  const contentDir = roots.find((r) => existsSync(join(r, 'courses', 'lv0.json')));
  if (!contentDir) { console.log('seed: content/ not found, skipping content seed'); return; }
  for (const file of ['lv0.json', 'lv1.json', 'lv2.json', 'lv3.json', 'lv4.json', 'lv5.json']) {
    const data = JSON.parse(readFileSync(join(contentDir, 'courses', file), 'utf8'));
    await q(`INSERT INTO courses (slug,title,level,description,sort_order) VALUES ($1,$2,$3,'', $4) ON CONFLICT (slug) DO NOTHING`,
      [data.course.slug, data.course.title, data.course.level, data.course.level]);
    const course = (await q('SELECT id FROM courses WHERE slug=$1', [data.course.slug])).rows[0];
    let ci = 0;
    for (const ch of data.chapters) {
      let chapter = (await q(`SELECT id FROM chapters WHERE course_id=$1 AND title=$2`, [course.id, ch.title])).rows[0];
      if (!chapter) chapter = (await q(`INSERT INTO chapters (course_id,title,sort_order) VALUES ($1,$2,$3) RETURNING id`, [course.id, ch.title, ci])).rows[0];
      let li = 0;
      for (const ls of ch.lessons) {
        await q(`INSERT INTO lessons (chapter_id,title,slug,body_md,starter_code,sort_order) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (chapter_id,slug) DO NOTHING`,
          [chapter.id, ls.title, ls.slug, ls.body_md, ls.starter_code, li]);
        li++;
      }
      ci++;
    }
  }
  // Problems (lesson lookup by slug across all lessons)
  const problems = JSON.parse(readFileSync(join(contentDir, 'problems', 'problems.json'), 'utf8'));
  for (const p of problems) {
    const lesson = p.lesson_slug ? (await q('SELECT id FROM lessons WHERE slug=$1 LIMIT 1', [p.lesson_slug])).rows[0] : null;
    await q(`INSERT INTO problems (slug,title,type,difficulty,lesson_id,statement_md,starter_code) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (slug) DO NOTHING`,
      [p.slug, p.title, p.type, p.difficulty, lesson?.id || null, p.statement_md, p.starter_code]);
    const prob = (await q('SELECT id FROM problems WHERE slug=$1', [p.slug])).rows[0];
    // Seed test cases only when the problem has none (never replace existing).
    const existing = (await q('SELECT COUNT(*)::int AS n FROM test_cases WHERE problem_id=$1', [prob.id])).rows[0].n;
    if (existing === 0) {
      let i = 0;
      for (const tc of p.test_cases) {
        await q(`INSERT INTO test_cases (problem_id,stdin,expected_stdout,sort_order) VALUES ($1,$2,$3,$4)`, [prob.id, tc.stdin, tc.expected_stdout, i++]);
      }
    }
  }
  console.log('seed: content seed checked (fill-only, existing rows untouched)');
}
