import { RequestHandler, Router } from 'express';
import { EmrRepository } from '../../shared/repository';
import { createAuthController } from './controller';
import { createAuthService } from './service';

export function createAuthRouter(repo: EmrRepository, requireAuth: RequestHandler): Router {
  const router = Router();
  const service = createAuthService(repo);
  const ctrl = createAuthController(service);

  router.post('/register', ctrl.register);
  router.post('/login', ctrl.login);
  router.post('/logout', ctrl.logout);
  router.post('/guest', ctrl.guest);
  router.post('/switch-mode', requireAuth, ctrl.switchMode);
  router.post('/lecturer-login', ctrl.lecturerLogin);
  router.get('/me', requireAuth, ctrl.me);
  router.patch('/me', requireAuth, ctrl.updateMe);

  return router;
}
