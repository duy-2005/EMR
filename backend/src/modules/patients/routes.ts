import { RequestHandler, Router } from 'express';
import { requireRole } from '../../middleware/rbac';
import { EmrRepository } from '../../shared/repository';
import { createPatientsController } from './controller';
import { createPatientsService } from './service';

export function createPatientsRouter(repo: EmrRepository, requireAuth: RequestHandler): Router {
  const router = Router();
  const service = createPatientsService(repo);
  const ctrl = createPatientsController(service);
  const staffOnly = requireRole('lecturer', 'admin');

  router.use(requireAuth);
  router.get('/export.csv', ctrl.exportCsv);
  router.post('/pacs-upload', staffOnly, ctrl.uploadPacs);
  router.get('/', ctrl.list);
  router.get('/:code', ctrl.getByCode);
  router.post('/', staffOnly, ctrl.create);
  router.patch('/:code', staffOnly, ctrl.update);
  router.delete('/:code', staffOnly, ctrl.remove);

  return router;
}
