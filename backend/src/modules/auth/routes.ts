import { RequestHandler, Router } from 'express';
import { createRateLimiter } from '../../middleware/rate-limit';
import { EmrRepository } from '../../shared/repository';
import { createAuthController } from './controller';
import { createAuthService } from './service';

export function createAuthRouter(repo: EmrRepository, requireAuth: RequestHandler): Router {
  const router = Router();
  const service = createAuthService(repo);
  const ctrl = createAuthController(service);

  const lecturerLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 5,
    keyPrefix: 'lecturer-login',
    message: 'Quá nhiều lần nhập sai mật khẩu giảng viên',
  });

  const authLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 40,
    keyPrefix: 'auth',
    message: 'Quá nhiều yêu cầu xác thực',
  });

  router.post('/register', authLimiter, ctrl.register);
  router.post('/login', authLimiter, ctrl.login);
  router.post('/logout', ctrl.logout);
  router.post('/guest', authLimiter, ctrl.guest);
  router.post('/switch-mode', requireAuth, ctrl.switchMode);
  router.post('/lecturer-login', lecturerLimiter, ctrl.lecturerLogin);
  router.get('/me', requireAuth, ctrl.me);
  router.patch('/me', requireAuth, ctrl.updateMe);

  return router;
}
