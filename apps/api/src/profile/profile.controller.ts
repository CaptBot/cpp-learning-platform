import { Controller, Get, NotFoundException, Query, Req, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../auth/auth.guard';
import { q } from '../db';
import { calcStreak, levelInfo, shanghaiTodayStr } from '../common/logic';

/** Parse a pagination param: integer, clamped to [min, max], else fallback. */
function pageParam(raw: any, fallback: number, min: number, max: number): number {
  const n = Number(raw);
  if (!Number.isInteger(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

@Controller('profile')
@UseGuards(JwtGuard)
export class ProfileController {
  @Get()
  async profile(@Req() req: any) {
    const { rows } = await q(
      'SELECT id,email,nickname,role,xp,level,created_at FROM users WHERE id=$1', [req.user.id]);
    if (!rows[0]) throw new NotFoundException('用户不存在');
    const user = rows[0];
    const info = levelInfo(user.xp);
    const completed = await q(
      'SELECT COUNT(*)::int AS n FROM learning_progress WHERE user_id=$1 AND completed=true', [req.user.id]);
    const checkins = await q(
      'SELECT COUNT(*)::int AS n FROM study_checkins WHERE user_id=$1', [req.user.id]);
    const anchor = shanghaiTodayStr();
    const recent = await q(
      `SELECT to_char(checkin_date, 'YYYY-MM-DD') AS d FROM study_checkins
       WHERE user_id = $1 AND checkin_date >= ($2::date - INTERVAL '400 days')`,
      [req.user.id, anchor]);
    return {
      user: { ...user, level: info.level },
      levelInfo: info,
      stats: {
        completedLessons: completed.rows[0].n,
        totalCheckins: checkins.rows[0].n,
        currentStreak: calcStreak(recent.rows.map((r: any) => r.d), anchor),
      },
    };
  }

  @Get('xp-events')
  async xpEvents(@Req() req: any, @Query('limit') limit?: string, @Query('offset') offset?: string) {
    const lim = pageParam(limit, 20, 1, 100);
    const off = pageParam(offset, 0, 0, Number.MAX_SAFE_INTEGER);
    const total = await q('SELECT COUNT(*)::int AS n FROM xp_events WHERE user_id=$1', [req.user.id]);
    const { rows } = await q(
      `SELECT id, amount, source, detail, balance_after, created_at FROM xp_events
       WHERE user_id=$1 ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3`,
      [req.user.id, lim, off]);
    return { items: rows, total: total.rows[0].n, limit: lim, offset: off };
  }
}
