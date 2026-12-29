import { Body, Controller, Get, NotFoundException, Post, Req, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { JwtGuard } from './auth.guard';
import { q } from '../db';
import { levelInfo } from '../common/logic';

/** Client IP for rate limiting: req.ip, else first x-forwarded-for hop. */
function clientIp(req: any): string {
  if (req?.ip) return req.ip;
  const xff = req?.headers?.['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) return xff.split(',')[0].trim();
  return req?.socket?.remoteAddress || '';
}

@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService) {}
  @Post('register') register(@Req() req: any, @Body() b: any) {
    b = b || {};
    return this.auth.register(b.email, b.password, b.nickname, b.activation_code, clientIp(req));
  }
  @Post('login') login(@Req() req: any, @Body() b: any) {
    b = b || {};
    return this.auth.login(b.email, b.password, clientIp(req));
  }
  @UseGuards(JwtGuard) @Get('me')
  async me(@Req() req: any) {
    const { rows } = await q('SELECT id,email,nickname,role,xp,level FROM users WHERE id=$1', [req.user.id]);
    if (!rows[0]) throw new NotFoundException('用户不存在');
    const info = levelInfo(rows[0].xp);
    // level always derived from xp so a stale stored value can't show Lv.0.
    return { ...rows[0], level: info.level, levelInfo: info };
  }
}
