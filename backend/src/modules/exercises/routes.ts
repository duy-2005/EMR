import { RequestHandler, Router } from 'express';
import { EmrRepository } from '../../shared/repository';
import { createExercisesController } from './controller';
import { createExercisesService } from './service';

export function createExercisesRouter(repo: EmrRepository, requireAuth: RequestHandler): Router {
  const router = Router();
  const service = createExercisesService(repo);
  const ctrl = createExercisesController(service);

  router.use(requireAuth);
  router.get('/', ctrl.list);
  router.get('/:patientCode', ctrl.getByPatientCode);
  router.put('/:patientCode/draft', ctrl.saveDraft);
  router.post('/:patientCode/submit', ctrl.submit);

  return router;
}
