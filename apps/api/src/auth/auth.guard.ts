import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import * as jwt from 'jsonwebtoken';
import { q } from '../db';
import { isUuid } from '../common/logic';
@Injectable()
export class JwtGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean | Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const h = req.headers.authorization || '';
    // X-Auth-Token fallback: some share-link proxies (LiveTerminal Caddy)
    // strip the Authorization header, so the web client sends both.
    const token = (h.startsWith('Bearer ') ? h.slice(7) : '') || req.headers['x-auth-token'] || '';
    if (!token) throw new UnauthorizedException('missing token');
    // No fallback secret: bootstrap refuses to start without JWT_SECRET.
    try { req.user = jwt.verify(token, process.env.JWT_SECRET as string); return true; }
    catch { throw new UnauthorizedException('invalid token'); }
  }
}
@Injectable()
export class AdminGuard extends JwtGuard {
  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    super.canActivate(ctx);
    const req = ctx.switchToHttp().getRequest();
    // Don't trust the role claim alone: it may be stale (demoted admin) for
    // the token's 7-day life. Confirm current role in DB.
    if (!isUuid(req.user?.id)) throw new UnauthorizedException('admin only');
    const { rows } = await q('SELECT role FROM users WHERE id=$1', [req.user.id]);
    if (rows[0]?.role !== 'admin') throw new UnauthorizedException('admin only');
    return true;
  }
}
