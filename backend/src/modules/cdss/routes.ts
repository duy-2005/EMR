import { RequestHandler, Router } from 'express';
import { requireRole } from '../../middleware/rbac';
import { EmrRepository } from '../../shared/repository';
import { createCdssController } from './controller';
import { createCdssService } from './service';

export function createCdssRouter(repo: EmrRepository, requireAuth: RequestHandler): Router {
  const router = Router();
  const service = createCdssService(repo);
  const ctrl = createCdssController(service);
  const staffOnly = requireRole('pharmacist', 'lecturer', 'admin');

  router.use(requireAuth);

  // Rules
  router.get('/rules', ctrl.listRules);
  router.post('/rules', staffOnly, ctrl.createRule);
  router.patch('/rules/:id', staffOnly, ctrl.updateRule);
  router.patch('/rules/:id/toggle', staffOnly, ctrl.toggleRule);
  router.delete('/rules/:id', staffOnly, ctrl.deleteRule);

  // Evaluation & committing orders
  router.post('/evaluate', ctrl.evaluate);
  router.post('/commit', ctrl.commit);

  // Logs (scoped inside service: students only see their own logs)
  router.get('/logs/export.csv', ctrl.exportLogsCsv);
  router.get('/logs', ctrl.listLogs);
  router.delete('/logs', requireRole('lecturer', 'admin'), ctrl.clearLogs);

  return router;
}
