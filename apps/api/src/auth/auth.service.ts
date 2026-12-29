import { BadRequestException, HttpException, Injectable, UnauthorizedException, ConflictException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import * as jwt from 'jsonwebtoken';
import { pool, q } from '../db';
import { levelInfo, normalizeActivationCode } from '../common/logic';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX = 10;

interface RateBucket { count: number; windowStart: number }

@Injectable()
export class AuthService {
  // In-memory rate limits keyed by IP+account: login counts failures only
  // (cleared on success), register counts every attempt. Fixed 10-min window.
  private loginFailures = new Map<string, RateBucket>();
  private registerAttempts = new Map<string, RateBucket>();

  private sign(u: any) {
    // No fallback secret: bootstrap refuses to start without JWT_SECRET.
    return jwt.sign({ id: u.id, email: u.email, role: u.role }, process.env.JWT_SECRET as string, { expiresIn: '7d' });
  }

  private bucket(map: Map<string, RateBucket>, key: string): RateBucket {
    const now = Date.now();
    let b = map.get(key);
    if (!b || now - b.windowStart >= RATE_WINDOW_MS) {
      b = { count: 0, windowStart: now };
      map.set(key, b);
    }
    if (map.size > 1000) {
      for (const [k, v] of map) if (now - v.windowStart >= RATE_WINDOW_MS) map.delete(k);
    }
    return b;
  }

  private checkRate(map: Map<string, RateBucket>, key: string) {
    if (this.bucket(map, key).count >= RATE_MAX)
      throw new HttpException('尝试过于频繁，请 10 分钟后再试', 429);
  }

  /**
   * Registration requires an admin-issued activation code; one code creates
   * exactly one account. The code claim and user insert run in one
   * transaction, and the claim is a conditional UPDATE, so two concurrent
   * registrations with the same code cannot both succeed.
   */
  async register(email: any, password: any, nickname: any, activationCode?: string, ip = '') {
    const cleanEmail = typeof email === 'string' ? email.trim() : '';
    const rateKey = `${ip}|${cleanEmail.toLowerCase()}`;
    this.checkRate(this.registerAttempts, rateKey);
    this.bucket(this.registerAttempts, rateKey).count += 1;
    if (!EMAIL_RE.test(cleanEmail)) throw new BadRequestException('邮箱格式不正确');
    if (typeof password !== 'string' || password.length < 6) throw new BadRequestException('密码至少 6 位');
    let cleanNickname = cleanEmail;
    if (nickname !== undefined && nickname !== null && nickname !== '') {
      if (typeof nickname !== 'string' || nickname.trim().length > 30)
        throw new BadRequestException('昵称不能超过 30 个字符');
      cleanNickname = nickname.trim() || cleanEmail;
    }
    const code = normalizeActivationCode(activationCode || '');
    if (!code) throw new BadRequestException('请输入有效的激活码（格式 CPP-XXXX-XXXX-XXXX）');
    const exists = await q('SELECT id FROM users WHERE email=$1', [cleanEmail]);
    if (exists.rows.length) throw new ConflictException('该邮箱已注册，请直接登录');
    const hash = await bcrypt.hash(password, 10);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const claim = await client.query(
        'UPDATE activation_codes SET used_at = now() WHERE code = $1 AND used_by IS NULL AND used_at IS NULL RETURNING id',
        [code],
      );
      if (!claim.rows.length) {
        const found = await client.query('SELECT id FROM activation_codes WHERE code = $1', [code]);
        throw new BadRequestException(found.rows.length ? '该激活码已被使用' : '激活码不存在，请核对后重试');
      }
      const { rows } = await client.query(
        'INSERT INTO users (email,password_hash,nickname,level) VALUES ($1,$2,$3,1) RETURNING id,email,nickname,role,xp,level',
        [cleanEmail, hash, cleanNickname],
      );
      await client.query('UPDATE activation_codes SET used_by = $2 WHERE id = $1', [claim.rows[0].id, rows[0].id]);
      await client.query('COMMIT');
      return { user: { ...rows[0], level: levelInfo(rows[0].xp).level, levelInfo: levelInfo(rows[0].xp) }, token: this.sign(rows[0]) };
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
  }

  async login(email: any, password: any, ip = '') {
    const cleanEmail = typeof email === 'string' ? email.trim() : '';
    if (!cleanEmail || typeof password !== 'string' || !password)
      throw new BadRequestException('邮箱和密码不能为空');
    const rateKey = `${ip}|${cleanEmail.toLowerCase()}`;
    this.checkRate(this.loginFailures, rateKey);
    const { rows } = await q('SELECT * FROM users WHERE email=$1', [cleanEmail]);
    const u = rows[0];
    if (!u || !(await bcrypt.compare(password, u.password_hash))) {
      this.bucket(this.loginFailures, rateKey).count += 1;
      throw new UnauthorizedException('邮箱或密码不正确');
    }
    this.loginFailures.delete(rateKey);
    const { password_hash, ...pub } = u;
    const info = levelInfo(u.xp);
    return { user: { ...pub, level: info.level, levelInfo: info }, token: this.sign(u) };
  }
}
