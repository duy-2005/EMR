import { RequestHandler, Router } from 'express';
import { EmrRepository } from '../../shared/repository';
import { createPracticeController } from './controller';
import { createPracticeService } from './service';

export function createPracticeRouter(repo: EmrRepository, requireAuth: RequestHandler): Router {
  const router = Router();
  const service = createPracticeService(repo);
  const ctrl = createPracticeController(service);

  router.use(requireAuth);
  router.post('/:patientCode/start', ctrl.startAtFrame);
  router.delete('/:patientCode', ctrl.reset);
  router.patch('/:patientCode/profile', ctrl.updateProfile);
  router.patch('/:patientCode/labs', ctrl.updateLabs);
  router.post('/:patientCode/notes', ctrl.addNote);
  router.delete('/:patientCode/meds/:medIndex', ctrl.stopMed);

  return router;
}
