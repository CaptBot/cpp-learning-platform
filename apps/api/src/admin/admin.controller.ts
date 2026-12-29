import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../auth/auth.guard';
import { pool, q } from '../db';
import { generateActivationCode, isUuid, validateImportProblems } from '../common/logic';
import { randomInt } from 'crypto';

function assertUuid(id: string) {
  if (!isUuid(id)) throw new BadRequestException('id 不合法（须为 UUID）');
}

/** limit defaults to 100, clamped to [1, 500]; offset defaults to 0, >= 0. */
function pageParams(limitRaw: any, offsetRaw: any): { limit: number; offset: number } {
  const limitNum = Math.floor(Number(limitRaw));
  const offsetNum = Math.floor(Number(offsetRaw));
  return {
    limit: Number.isFinite(limitNum) && limitNum > 0 ? Math.min(limitNum, 500) : 100,
    offset: Number.isFinite(offsetNum) && offsetNum > 0 ? offsetNum : 0,
  };
}

@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  // Courses
  @Get('courses') courses() { return q('SELECT * FROM courses ORDER BY sort_order').then(r => r.rows); }
  @Post('courses')
  async addCourse(@Body() b: any) {
    b = b || {};
    if (typeof b.slug !== 'string' || !b.slug.trim() || typeof b.title !== 'string' || !b.title.trim())
      throw new BadRequestException('slug 和 title 不能为空');
    const { rows } = await q(
      `INSERT INTO courses (slug,title,level,description,sort_order) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [b.slug.trim(), b.title.trim(), Number.isInteger(b.level) ? b.level : 0,
       typeof b.description === 'string' ? b.description : '',
       Number.isInteger(b.sort_order) ? b.sort_order : 0]);
    return rows[0];
  }
  @Put('courses/:id')
  async updCourse(@Param('id') id: string, @Body() b: any) {
    assertUuid(id);
    b = b || {};
    const { rows } = await q(`UPDATE courses SET title=$2,description=$3 WHERE id=$1 RETURNING *`, [id, b.title, b.description]);
    if (!rows[0]) throw new NotFoundException('课程不存在');
    return rows[0];
  }
  @Delete('courses/:id')
  async delCourse(@Param('id') id: string) {
    assertUuid(id);
    const { rows } = await q('DELETE FROM courses WHERE id=$1 RETURNING id', [id]);
    if (!rows.length) throw new NotFoundException('课程不存在');
    return { ok: true };
  }

  // Problems
  @Get('problems') problems() { return q('SELECT * FROM problems ORDER BY sort_order, slug').then(r => r.rows); }
  @Post('problems')
  async addProblem(@Body() b: any) {
    b = b || {};
    if (typeof b.slug !== 'string' || !b.slug.trim() || typeof b.title !== 'string' || !b.title.trim())
      throw new BadRequestException('slug 和 title 不能为空');
    if (!['fill', 'fix', 'code'].includes(b.type)) throw new BadRequestException('type 必须是 fill / fix / code');
    if (typeof b.statement_md !== 'string' || !b.statement_md.trim()) throw new BadRequestException('statement_md 不能为空');
    const difficulty = b.difficulty === undefined ? 1 : b.difficulty;
    if (!Number.isInteger(difficulty) || difficulty < 1 || difficulty > 5)
      throw new BadRequestException('difficulty 必须是 1-5 的整数');
    let lessonId: string | null = null;
    if (b.lesson_id !== undefined && b.lesson_id !== null && b.lesson_id !== '') {
      if (!isUuid(b.lesson_id)) throw new BadRequestException('lesson_id 不合法');
      const lesson = (await q('SELECT id FROM lessons WHERE id=$1', [b.lesson_id])).rows[0];
      if (!lesson) throw new NotFoundException('课时不存在');
      lessonId = lesson.id;
    }
    const { rows } = await q(
      `INSERT INTO problems (slug,title,type,difficulty,lesson_id,statement_md,starter_code,solution_code,sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,(SELECT COALESCE(MAX(sort_order)+1,0) FROM problems)) RETURNING *`,
      [b.slug.trim(), b.title.trim(), b.type, difficulty, lessonId, b.statement_md,
       typeof b.starter_code === 'string' ? b.starter_code : '',
       typeof b.solution_code === 'string' ? b.solution_code : '']);
    return rows[0];
  }
  @Put('problems/:id')
  async updProblem(@Param('id') id: string, @Body() b: any) {
    assertUuid(id);
    b = b || {};
    const { rows } = await q(`UPDATE problems SET title=$2,statement_md=$3,starter_code=$4 WHERE id=$1 RETURNING *`,
      [id, b.title, b.statement_md, b.starter_code]);
    if (!rows[0]) throw new NotFoundException('题目不存在');
    return rows[0];
  }
  @Delete('problems/:id')
  async delProblem(@Param('id') id: string) {
    assertUuid(id);
    const { rows } = await q('DELETE FROM problems WHERE id=$1 RETURNING id', [id]);
    if (!rows.length) throw new NotFoundException('题目不存在');
    return { ok: true };
  }

  // Test cases
  @Get('problems/:id/testcases')
  async cases(@Param('id') id: string) {
    assertUuid(id);
    const prob = (await q('SELECT id FROM problems WHERE id=$1', [id])).rows[0];
    if (!prob) throw new NotFoundException('题目不存在');
    return (await q('SELECT * FROM test_cases WHERE problem_id=$1 ORDER BY sort_order', [id])).rows;
  }
  @Post('problems/:id/testcases')
  async addCase(@Param('id') id: string, @Body() b: any) {
    assertUuid(id);
    b = b || {};
    if (typeof b.expected_stdout !== 'string') throw new BadRequestException('expected_stdout 必须是字符串');
    if (b.stdin !== undefined && typeof b.stdin !== 'string') throw new BadRequestException('stdin 必须是字符串');
    const prob = (await q('SELECT id FROM problems WHERE id=$1', [id])).rows[0];
    if (!prob) throw new NotFoundException('题目不存在');
    const { rows } = await q(
      `INSERT INTO test_cases (problem_id,stdin,expected_stdout,sort_order) VALUES ($1,$2,$3,$4) RETURNING *`,
      [id, b.stdin || '', b.expected_stdout, Number.isInteger(b.sort_order) ? b.sort_order : 0]);
    return rows[0];
  }
  @Delete('testcases/:id')
  async delCase(@Param('id') id: string) {
    assertUuid(id);
    const { rows } = await q('DELETE FROM test_cases WHERE id=$1 RETURNING id', [id]);
    if (!rows.length) throw new NotFoundException('测试用例不存在');
    return { ok: true };
  }

  @Get('users')
  async users(@Query('limit') limitRaw?: string, @Query('offset') offsetRaw?: string) {
    const { limit, offset } = pageParams(limitRaw, offsetRaw);
    const total = (await q('SELECT COUNT(*)::int AS n FROM users')).rows[0].n;
    const items = (await q(
      'SELECT id,email,nickname,role,xp,level,created_at FROM users ORDER BY created_at DESC LIMIT $1 OFFSET $2',
      [limit, offset])).rows;
    return { items, total };
  }

  @Delete('users/:id')
  async delUser(@Param('id') id: string, @Req() req: any) {
    assertUuid(id);
    if (id === req.user?.id) throw new BadRequestException('不能删除自己的账号');
    // Atomic guard: only non-admin rows can be deleted, even if the role
    // changed between a check and the delete. FK cascades remove
    // learning_progress/submissions/study_checkins/xp_events;
    // activation_codes.used_by/created_by SET NULL keeps the audit trail.
    const { rows } = await q("DELETE FROM users WHERE id=$1 AND role <> 'admin' RETURNING id", [id]);
    if (!rows.length) {
      const cur = (await q('SELECT role FROM users WHERE id=$1', [id])).rows;
      if (!cur.length) throw new NotFoundException('用户不存在');
      throw new BadRequestException('不能删除管理员账号');
    }
    return { ok: true };
  }

  /**
   * Drag reorder: { type: 'chapters'|'lessons'|'problems', ids: [...] }
   * ids must be the complete sibling list (same course / same chapter / all
   * problems) in the new order; sort_order is rewritten transactionally.
   */
  @Put('reorder')
  async reorder(@Body() b: any) {
    const type = b?.type;
    const ids: any[] = Array.isArray(b?.ids) ? b.ids : [];
    if (!['chapters', 'lessons', 'problems'].includes(type)) throw new BadRequestException('type 必须是 chapters / lessons / problems');
    if (ids.length === 0 || ids.length > 500) throw new BadRequestException('ids 数量不合法');
    if (!ids.every(isUuid)) throw new BadRequestException('ids 必须是 UUID');
    if (new Set(ids).size !== ids.length) throw new BadRequestException('ids 有重复');

    const table = type as string;
    const parentCol = type === 'chapters' ? 'course_id' : type === 'lessons' ? 'chapter_id' : null;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const cols = parentCol ? `id, ${parentCol} AS parent_id` : 'id';
      const { rows } = await client.query(`SELECT ${cols} FROM ${table} WHERE id = ANY($1::uuid[])`, [ids]);
      if (rows.length !== ids.length) throw new BadRequestException('部分 id 不存在');
      if (parentCol) {
        const parents = new Set(rows.map((r: any) => r.parent_id));
        if (parents.size !== 1) throw new BadRequestException('只能在同一父级内排序');
        const total = (await client.query(`SELECT COUNT(*)::int AS n FROM ${table} WHERE ${parentCol}=$1`, [[...parents][0]])).rows[0].n;
        if (total !== ids.length) throw new BadRequestException('ids 必须是该父级下的完整列表');
      } else {
        const total = (await client.query(`SELECT COUNT(*)::int AS n FROM ${table}`)).rows[0].n;
        if (total !== ids.length) throw new BadRequestException('ids 必须是全部题目列表');
      }
      for (let i = 0; i < ids.length; i++) {
        await client.query(`UPDATE ${table} SET sort_order=$2 WHERE id=$1`, [ids[i], i]);
      }
      await client.query('COMMIT');
      return { ok: true, type, count: ids.length };
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
  }

  /**
   * Import problems from a JSON file parsed by the frontend.
   * Body: array or { problems: [...] } (see validateImportProblems).
   * Upserts by slug; test_cases replaced only when provided; solution_code
   * kept when not provided. Each problem is one transaction: the problem
   * row and its test-case replacement commit or roll back together, and
   * created/updated are counted only after a successful commit.
   */
  @Post('import/problems')
  async importProblems(@Body() b: any) {
    if (JSON.stringify(b || '').length > 2_000_000) throw new BadRequestException('导入内容过大（上限约 2MB）');
    const { valid, failed, fatal } = validateImportProblems(b);
    if (fatal) throw new BadRequestException(fatal);
    let created = 0;
    let updated = 0;
    for (const p of valid) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        let lessonId: string | null = null;
        if (p.lesson_slug) {
          const lesson = (await client.query('SELECT id FROM lessons WHERE slug=$1 LIMIT 1', [p.lesson_slug])).rows[0];
          if (!lesson) throw new Error(`lesson_slug 不存在：${p.lesson_slug}`);
          lessonId = lesson.id;
        }
        const { rows } = await client.query(
          `INSERT INTO problems (slug,title,type,difficulty,lesson_id,statement_md,starter_code,solution_code,sort_order)
           VALUES ($1,$2,$3,$4,$5,$6,$7,COALESCE($8,''),(SELECT COALESCE(MAX(sort_order)+1,0) FROM problems))
           ON CONFLICT (slug) DO UPDATE SET
             title=EXCLUDED.title, type=EXCLUDED.type, difficulty=EXCLUDED.difficulty,
             statement_md=EXCLUDED.statement_md, starter_code=EXCLUDED.starter_code,
             solution_code=COALESCE($8, problems.solution_code),
             lesson_id=COALESCE(EXCLUDED.lesson_id, problems.lesson_id)
           RETURNING id, (xmax = 0) AS created`,
          [p.slug, p.title, p.type, p.difficulty, lessonId, p.statement_md, p.starter_code, p.solution_code]);
        const prob = rows[0];
        if (p.test_cases !== undefined) {
          await client.query('DELETE FROM test_cases WHERE problem_id=$1', [prob.id]);
          for (let i = 0; i < p.test_cases.length; i++) {
            await client.query('INSERT INTO test_cases (problem_id,stdin,expected_stdout,sort_order) VALUES ($1,$2,$3,$4)',
              [prob.id, p.test_cases[i].stdin, p.test_cases[i].expected_stdout, i]);
          }
        }
        await client.query('COMMIT');
        if (prob.created) created += 1; else updated += 1;
      } catch (e: any) {
        await client.query('ROLLBACK').catch(() => undefined);
        failed.push({ slug: p.slug, error: e?.message || '导入失败' });
      } finally {
        client.release();
      }
    }
    return { created, updated, failed };
  }

  // ---- Activation codes: one code = one account, admin-issued ----
  // Declared before the list route; there is no GET activation-codes/:id,
  // so 'unused-codes' cannot be swallowed by a param route.
  @Get('activation-codes/unused-codes')
  async unusedActivationCodes() {
    const { rows } = await q(
      `SELECT code FROM activation_codes
       WHERE used_by IS NULL AND used_at IS NULL
       ORDER BY created_at DESC`);
    return { codes: rows.map((r: any) => r.code) };
  }

  @Get('activation-codes')
  async listActivationCodes(
    @Query('status') statusRaw?: string,
    @Query('limit') limitRaw?: string,
    @Query('offset') offsetRaw?: string,
  ) {
    const status = statusRaw === undefined || statusRaw === '' ? 'all' : statusRaw;
    if (!['all', 'unused', 'used'].includes(status))
      throw new BadRequestException('status 必须是 all / unused / used');
    const { limit, offset } = pageParams(limitRaw, offsetRaw);
    const counts = (await q(
      `SELECT COUNT(*)::int AS all_count,
              COUNT(*) FILTER (WHERE used_by IS NULL AND used_at IS NULL)::int AS unused_count
       FROM activation_codes`)).rows[0];
    const all = counts.all_count;
    const unused = counts.unused_count;
    const used = all - unused;
    const where = status === 'unused'
      ? 'WHERE ac.used_by IS NULL AND ac.used_at IS NULL'
      : status === 'used'
        ? 'WHERE ac.used_by IS NOT NULL OR ac.used_at IS NOT NULL'
        : '';
    const items = (await q(
      `SELECT ac.id, ac.code, ac.note, ac.created_at, ac.used_at,
              u.email AS used_by_email, u.nickname AS used_by_nickname
       FROM activation_codes ac LEFT JOIN users u ON u.id = ac.used_by
       ${where}
       ORDER BY ac.created_at DESC LIMIT $1 OFFSET $2`, [limit, offset])).rows;
    const total = status === 'unused' ? unused : status === 'used' ? used : all;
    return { items, total, unused, used, all };
  }

  @Post('activation-codes')
  async generateActivationCodes(@Req() req: any, @Body() b: any) {
    const count = Math.floor(Number(b?.count) || 0);
    if (count < 1 || count > 100) throw new BadRequestException('一次生成 1–100 个激活码');
    const note = String(b?.note || '').slice(0, 100);
    const created: any[] = [];
    // Crypto-grade randomness; retry on the (astronomically unlikely) collision.
    for (let i = 0; i < count; i++) {
      for (let attempt = 0; attempt < 10; attempt++) {
        const code = generateActivationCode(() => randomInt(0, 1_000_000) / 1_000_000);
        const { rows } = await q(
          `INSERT INTO activation_codes (code, note, created_by) VALUES ($1,$2,$3)
           ON CONFLICT (code) DO NOTHING RETURNING id, code, note, created_at`,
          [code, note, req.user?.id || null]);
        if (rows.length) { created.push(rows[0]); break; }
        if (attempt === 9) throw new BadRequestException('激活码生成冲突，请重试');
      }
    }
    return { created };
  }

  @Delete('activation-codes/:id')
  async deleteActivationCode(@Param('id') id: string) {
    assertUuid(id);
    const { rows } = await q(
      'DELETE FROM activation_codes WHERE id=$1 AND used_by IS NULL AND used_at IS NULL RETURNING id', [id]);
    if (!rows.length) {
      const exists = (await q('SELECT id FROM activation_codes WHERE id=$1', [id])).rows.length > 0;
      if (!exists) throw new NotFoundException('激活码不存在');
      throw new BadRequestException('只能删除未使用的激活码（已使用的保留备查）');
    }
    return { ok: true };
  }
}
