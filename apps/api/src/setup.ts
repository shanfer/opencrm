import { INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { randomUUID } from 'crypto';
import { NextFunction, Request, Response } from 'express';

// Shared by main.ts and the e2e tests so both run the same request pipeline.
export function setupApp(app: INestApplication) {
  app.use(cookieParser());
  // Public endpoints (web-to-lead forms) may be called from any website. They carry no cookies/credentials.
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (!req.originalUrl.startsWith('/api/public/')) return next();
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') { res.status(204).end(); return; }
    next();
  });
  app.use((req: any, res: Response, next: NextFunction) => {
    req.id = randomUUID();
    res.setHeader('X-Request-Id', req.id);
    next();
  });
  // CSRF defence for cookie auth: state-changing requests must carry a custom header, which browsers
  // will not attach cross-site without a CORS preflight (and CORS only allows APP_URL).
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    if (req.originalUrl.startsWith('/api/public/')) return next(); // anonymous, credential-less endpoints
    if (req.headers['x-requested-with'] === 'OpenCRM') return next();
    res.status(403).json({ error: { code: 'CSRF', message: 'Missing X-Requested-With header' } });
  });
  app.setGlobalPrefix('api');
}
