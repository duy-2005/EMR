import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express, { Express } from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { createAuthMiddleware } from './middleware/auth';
import { errorHandler } from './middleware/error-handler';
import { createRateLimiter } from './middleware/rate-limit';
import { createAuthRouter } from './modules/auth/routes';
import { createCdssRouter } from './modules/cdss/routes';
import { createExercisesRouter } from './modules/exercises/routes';
import { createInstructorRouter } from './modules/instructor/routes';
import { createPatientsRouter } from './modules/patients/routes';
import { createPharmacyRouter } from './modules/pharmacy/routes';
import { createPracticeRouter } from './modules/practice/routes';
import { EmrRepository } from './shared/repository';

export function createApp(repo: EmrRepository): Express {
  const app = express();
  const requireAuth = createAuthMiddleware(repo);

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
          connectSrc: ["'self'", 'https:'],
          fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(
    cors((req, callback) => {
      const origin = req.header('Origin');
      if (!origin) return callback(null, { origin: true, credentials: true });
      const host = req.header('x-forwarded-host') || req.header('host');
      try {
        if (host && new URL(origin).host === host) {
          return callback(null, { origin: true, credentials: true });
        }
      } catch {
        // ignore invalid origin
      }
      if (env.nodeEnv !== 'production' && env.corsOrigins.includes('*')) {
        return callback(null, { origin: true, credentials: true });
      }
      if (env.corsOrigins.includes(origin)) {
        return callback(null, { origin: true, credentials: true });
      }
      return callback(new Error(`CORS origin not allowed: ${origin}`));
    })
  );
  app.use(express.json({ limit: '10mb' }));

  // Prevent browser/proxy caching on authenticated & sensitive API responses
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Lightweight health/keep-alive endpoints (bypass rate limiter so Render & cron-job pings never get throttled)
  app.head('/api/health', (_req, res) => {
    res.status(200).end();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      mode: repo.mode,
      timestamp: new Date().toISOString(),
    });
  });

  if (env.nodeEnv === 'production') {
    app.use(
      '/api',
      createRateLimiter({
        windowMs: 15 * 60 * 1000,
        max: 400,
        keyPrefix: 'global',
        message: 'Quá nhiều yêu cầu từ địa chỉ IP này',
      })
    );
  }

  app.use('/api/auth', createAuthRouter(repo, requireAuth));
  app.use('/api/patients', createPatientsRouter(repo, requireAuth));
  app.use('/api/practice', createPracticeRouter(repo, requireAuth));
  app.use('/api/pharmacy', createPharmacyRouter(repo, requireAuth));
  app.use('/api/cdss', createCdssRouter(repo, requireAuth));
  app.use('/api/exercises', createExercisesRouter(repo, requireAuth));
  app.use('/api/instructor', createInstructorRouter(repo, requireAuth));

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'Endpoint không tồn tại.' });
  });

  // Serve built Frontend SPA on the same origin (single-service deploy on Render)
  const frontendDistDir = path.resolve(__dirname, '../../frontend/dist');
  const frontendIndexHtml = path.join(frontendDistDir, 'index.html');
  if (fs.existsSync(frontendIndexHtml)) {
    app.use(
      express.static(frontendDistDir, {
        index: false,
        maxAge: '7d',
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(frontendIndexHtml);
    });
  }

  app.use(errorHandler);
  return app;
}
