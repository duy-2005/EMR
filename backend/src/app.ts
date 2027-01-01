import cors from 'cors';
import express, { Express } from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { createAuthMiddleware } from './middleware/auth';
import { errorHandler } from './middleware/error-handler';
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

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (env.corsOrigins.includes('*') || env.corsOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`CORS origin not allowed: ${origin}`));
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      mode: repo.mode,
      allowRoleSelection: env.allowRoleSelectionOnRegister,
      timestamp: new Date().toISOString(),
    });
  });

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

  app.use(errorHandler);
  return app;
}
