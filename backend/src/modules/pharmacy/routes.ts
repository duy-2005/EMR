import { RequestHandler, Router } from 'express';
import { EmrRepository } from '../../shared/repository';
import { createPharmacyController } from './controller';
import { createPharmacyService } from './service';

export function createPharmacyRouter(repo: EmrRepository, requireAuth: RequestHandler): Router {
  const router = Router();
  const service = createPharmacyService(repo);
  const ctrl = createPharmacyController(service);

  router.use(requireAuth);
  router.get('/meta', ctrl.meta);
  router.get('/stock', ctrl.stock);
  router.get('/lookup', ctrl.lookup);

  return router;
}
