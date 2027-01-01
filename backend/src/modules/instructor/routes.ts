import { RequestHandler, Router } from 'express';
import { requireRole } from '../../middleware/rbac';
import { EmrRepository } from '../../shared/repository';
import { createInstructorController } from './controller';
import { createInstructorService } from './service';

export function createInstructorRouter(repo: EmrRepository, requireAuth: RequestHandler): Router {
  const router = Router();
  const service = createInstructorService(repo);
  const ctrl = createInstructorController(service);

  router.use(requireAuth, requireRole('lecturer', 'admin'));
  router.get('/submissions/export.csv', ctrl.exportCsv);
  router.get('/submissions', ctrl.listSubmissions);
  router.delete('/submissions', ctrl.deleteBulk);
  router.delete('/submissions/:id', ctrl.deleteOne);
  router.patch('/submissions/:id/grade', ctrl.grade);
  router.get('/stats', ctrl.stats);

  return router;
}
