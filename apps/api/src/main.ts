import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { seed } from './seed';
import { migrate } from './db';
// express is a direct dependency (also pulled in by @nestjs/platform-express);
// no @types/express, so require() instead of import.
const express = require('express');

async function bootstrap() {
  // Fail fast: never sign/verify tokens with a guessable fallback secret.
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET 未设置：拒绝启动。请在环境变量中配置 JWT_SECRET（随机长字符串）后重启。');
  }
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  const server = app.getHttpAdapter().getInstance();
  // Body limits: 256kb globally; admin problem import posts a whole JSON
  // file, so that one route gets 2MB. The import parser runs first and
  // body-parser skips re-parsing in the global one.
  server.use('/admin/import/problems', express.json({ limit: '2mb' }));
  server.use(express.json({ limit: '256kb' }));
  server.use((err: any, _req: any, res: any, next: any) => {
    if (err?.type === 'entity.too.large')
      return res.status(413).json({ statusCode: 413, message: '请求体过大' });
    if (err instanceof SyntaxError)
      return res.status(400).json({ statusCode: 400, message: '请求体不是合法 JSON' });
    return next(err);
  });
  // Same-origin deployment by default: no CORS reflection. Set CORS_ORIGINS
  // (comma-separated exact origins) only if a cross-origin client appears.
  const corsOrigins = (process.env.CORS_ORIGINS || '')
    .split(',').map((s) => s.trim()).filter(Boolean);
  app.enableCors(corsOrigins.length
    ? { origin: corsOrigins, credentials: true }
    : { origin: false });
  await migrate();
  try { await seed(); } catch (e) { console.error('seed failed (DB may not be ready yet):', (e as Error).message); }
  await app.listen(process.env.PORT || 3000);
  console.log(`api listening on ${process.env.PORT || 3000}`);
}
bootstrap().catch((e) => {
  console.error('api failed to start:', (e as Error).message);
  process.exit(1);
});
