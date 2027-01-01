import { RequestHandler, Router } from 'express';
import { EmrRepository } from '../../shared/repository';
import { createPatientsController } from './controller';
import { createPatientsService } from './service';

export function createPatientsRouter(repo: EmrRepository, requireAuth: RequestHandler): Router {
  const router = Router();
  const service = createPatientsService(repo);
  const ctrl = createPatientsController(service);

  router.use(requireAuth);
  router.get('/export.csv', ctrl.exportCsv);
  router.get('/', ctrl.list);
  router.get('/:code', ctrl.getByCode);

  return router;
}
