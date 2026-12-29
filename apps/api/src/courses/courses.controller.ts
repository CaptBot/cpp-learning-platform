import { Controller, Get, NotFoundException, Param, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../auth/auth.guard';
import { q } from '../db';
@Controller()
export class CoursesController {
  // Login required, homepage included (Tiger 2026-12-28: 未登录时首页不能看).
  // Counts ride along so the homepage needs no detail/problem fetches.
  // problem_count = problems linked to this course's lessons;
  // total_problem_count = every problem in the bank (incl. unlinked).
  @UseGuards(JwtGuard)
  @Get('courses')
  async list() {
    return (await q(`
      SELECT c.*,
        (SELECT COUNT(*)::int FROM chapters ch WHERE ch.course_id = c.id) AS chapter_count,
        (SELECT COUNT(*)::int FROM lessons l JOIN chapters ch ON ch.id = l.chapter_id WHERE ch.course_id = c.id) AS lesson_count,
        (SELECT COUNT(*)::int FROM problems p JOIN lessons l ON l.id = p.lesson_id
           JOIN chapters ch ON ch.id = l.chapter_id WHERE ch.course_id = c.id) AS problem_count,
        (SELECT COUNT(*)::int FROM problems) AS total_problem_count
      FROM courses c ORDER BY c.sort_order`)).rows;
  }
  @UseGuards(JwtGuard)
  @Get('courses/:slug')
  async detail(@Param('slug') slug: string) {
    const course = (await q('SELECT * FROM courses WHERE slug=$1', [slug])).rows[0];
    if (!course) throw new NotFoundException('课程不存在');
    const chapters = (await q('SELECT * FROM chapters WHERE course_id=$1 ORDER BY sort_order', [course.id])).rows;
    for (const ch of chapters) {
      ch.lessons = (await q('SELECT id,chapter_id,title,slug,sort_order FROM lessons WHERE chapter_id=$1 ORDER BY sort_order', [ch.id])).rows;
    }
    return { ...course, chapters };
  }
  @UseGuards(JwtGuard)
  @Get('lessons/:slug')
  async lesson(@Param('slug') slug: string) {
    const { rows } = await q('SELECT * FROM lessons WHERE slug=$1', [slug]);
    if (!rows[0]) throw new NotFoundException('课时不存在');
    return rows[0];
  }
  @UseGuards(JwtGuard)
  @Get('problems')
  async problems() { return (await q('SELECT id,slug,title,type,difficulty,lesson_id,statement_md,starter_code,sort_order FROM problems ORDER BY sort_order, slug')).rows; }
  @UseGuards(JwtGuard)
  @Get('problems/:slug')
  async problem(@Param('slug') slug: string) {
    // No test_cases here: expected outputs are the answer key.
    const p = (await q('SELECT id,slug,title,type,difficulty,lesson_id,statement_md,starter_code FROM problems WHERE slug=$1', [slug])).rows[0];
    if (!p) throw new NotFoundException('题目不存在');
    return p;
  }
  // ⌘K command palette search (login required): lessons / problems / knowledge points.
  @UseGuards(JwtGuard)
  @Get('search')
  async search(@Query('q') raw?: string) {
    const term = (raw || '').trim().slice(0, 100);
    if (!term) return { lessons: [], problems: [], knowledge: [] };
    const like = '%' + term.replace(/[%_\\]/g, (c) => '\\' + c) + '%';
    const lessons = (await q(
      `SELECT l.slug, l.title, ch.id AS chapter_id, ch.title AS chapter_title,
              c.slug AS course_slug, c.title AS course_title
       FROM lessons l JOIN chapters ch ON ch.id = l.chapter_id JOIN courses c ON c.id = ch.course_id
       WHERE l.title ILIKE $1 OR l.slug ILIKE $1 OR l.body_md ILIKE $1
       ORDER BY c.sort_order, ch.sort_order, l.sort_order LIMIT 8`, [like])).rows;
    const problems = (await q(
      `SELECT p.slug, p.title, p.type, l.slug AS lesson_slug
       FROM problems p LEFT JOIN lessons l ON l.id = p.lesson_id
       WHERE p.title ILIKE $1 OR p.slug ILIKE $1 OR p.statement_md ILIKE $1
       ORDER BY p.sort_order, p.slug LIMIT 8`, [like])).rows;
    const knowledge = (await q(
      `SELECT k.slug, k.title, l.slug AS lesson_slug
       FROM knowledge_points k LEFT JOIN lessons l ON l.id = k.lesson_id
       WHERE k.title ILIKE $1 OR k.slug ILIKE $1
       ORDER BY k.slug LIMIT 8`, [like])).rows;
    return { lessons, problems, knowledge };
  }
}
