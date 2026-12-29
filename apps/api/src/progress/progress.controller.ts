import { BadRequestException, Body, Controller, Get, NotFoundException, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../auth/auth.guard';
import { pool, q } from '../db';
import { calcStreak, isUuid, isValidDateStr, isValidMonthStr, levelInfo, shanghaiTodayStr } from '../common/logic';

/**
 * Check-in business date is Asia/Shanghai today, computed server-side.
 * A client-supplied date must equal it exactly: no backfilling yesterday,
 * no pre-checking tomorrow, whatever the client's timezone.
 */
function resolveCheckinDate(input: any): string {
  const today = shanghaiTodayStr();
  if (input === undefined || input === null || input === '') return today;
  if (!isValidDateStr(input)) throw new BadRequestException('date 格式应为 YYYY-MM-DD');
  if (input !== today) throw new BadRequestException('只能打卡今天（Asia/Shanghai），不能补打或预打');
  return today;
}

async function streakFor(userId: string, anchorToday: string): Promise<number> {
  const { rows } = await q(
    `SELECT to_char(checkin_date, 'YYYY-MM-DD') AS d FROM study_checkins
     WHERE user_id = $1 AND checkin_date >= ($2::date - INTERVAL '400 days')`,
    [userId, anchorToday]);
  return calcStreak(rows.map((r: any) => r.d), anchorToday);
}

@Controller('progress')
@UseGuards(JwtGuard)
export class ProgressController {
  @Get()
  async list(@Req() req: any) {
    return (await q('SELECT lesson_id, completed, updated_at FROM learning_progress WHERE user_id=$1', [req.user.id])).rows;
  }

  @Post('complete')
  async complete(@Req() req: any, @Body() b: any) {
    b = b || {};
    // Validate everything before any write: a bad date/lesson must not
    // leave progress or XP behind.
    const date = resolveCheckinDate(b.date);
    if (!isUuid(b.lesson_id)) throw new BadRequestException('lesson_id 不合法');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const lesson = (await client.query('SELECT id, title, slug FROM lessons WHERE id=$1', [b.lesson_id])).rows[0];
      if (!lesson) throw new NotFoundException('课时不存在');
      // RETURNING only fires on insert or false->true flip, so xpAwarded is
      // exactly "first completion" even under concurrent requests.
      const { rows } = await client.query(
        `INSERT INTO learning_progress (user_id,lesson_id,completed) VALUES ($1,$2,true)
         ON CONFLICT (user_id,lesson_id) DO UPDATE SET completed=true, updated_at=now()
         WHERE learning_progress.completed = false
         RETURNING completed`,
        [req.user.id, b.lesson_id]);
      const xpAwarded = rows.length > 0;
      let awarded: { xp: number; level: number } | null = null;
      if (xpAwarded) {
        // Same transaction: balance, level (Lv.1 start, cap 100) and the
        // xp_events ledger row land together or not at all.
        const upd = await client.query(
          `UPDATE users SET xp=xp+10, level=LEAST(100, GREATEST(1, (xp+10)/100 + 1))
           WHERE id=$1 RETURNING xp, level`, [req.user.id]);
        awarded = upd.rows[0];
        await client.query(
          `INSERT INTO xp_events (user_id, amount, source, detail, balance_after)
           VALUES ($1, 10, 'lesson_complete', $2, $3)`,
          [req.user.id, lesson.title || lesson.slug, awarded.xp]);
      }
      // Completing a lesson counts as today's study check-in.
      await client.query(
        `INSERT INTO study_checkins (user_id, checkin_date, source) VALUES ($1,$2,'complete')
         ON CONFLICT (user_id, checkin_date) DO NOTHING`, [req.user.id, date]);
      await client.query('COMMIT');
      return { ok: true, xpAwarded, checkedIn: true, date, ...(awarded ? { xp: awarded.xp, level: awarded.level, levelInfo: levelInfo(awarded.xp) } : {}) };
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
  }

  @Get('checkins')
  async checkins(@Req() req: any, @Query('month') month?: string, @Query('today') today?: string) {
    // Anchor is always Shanghai today; a client `today` is only format-checked.
    if (today !== undefined && today !== '' && !isValidDateStr(today))
      throw new BadRequestException('today 格式应为 YYYY-MM-DD');
    const anchor = shanghaiTodayStr();
    if (month !== undefined && month !== '' && !isValidMonthStr(month))
      throw new BadRequestException('month 格式应为 YYYY-MM（月份 01-12）');
    const m = month || anchor.slice(0, 7);
    const start = m + '-01';
    const { rows } = await q(
      `SELECT to_char(checkin_date, 'YYYY-MM-DD') AS d FROM study_checkins
       WHERE user_id = $1 AND checkin_date >= $2::date AND checkin_date < ($2::date + INTERVAL '1 month')
       ORDER BY checkin_date`,
      [req.user.id, start]);
    const dates = rows.map((r: any) => r.d);
    return {
      month: m,
      dates,
      streak: await streakFor(req.user.id, anchor),
      todayChecked: dates.includes(anchor) || (await this.hasDate(req.user.id, anchor)),
    };
  }

  private async hasDate(userId: string, date: string): Promise<boolean> {
    const { rows } = await q('SELECT 1 FROM study_checkins WHERE user_id=$1 AND checkin_date=$2::date', [userId, date]);
    return rows.length > 0;
  }

  @Post('checkin')
  async checkin(@Req() req: any, @Body() b: any) {
    const date = resolveCheckinDate(b?.date);
    await q(`INSERT INTO study_checkins (user_id, checkin_date, source) VALUES ($1,$2,'manual')
      ON CONFLICT (user_id, checkin_date) DO NOTHING`, [req.user.id, date]);
    return { ok: true, date, streak: await streakFor(req.user.id, date), todayChecked: true };
  }
}
