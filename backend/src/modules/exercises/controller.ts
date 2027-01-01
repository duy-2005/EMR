import { RequestHandler } from 'express';
import { createExercisesService, draftSchema, submitSchema } from './service';

export function createExercisesController(service: ReturnType<typeof createExercisesService>) {
  const list: RequestHandler = async (req, res, next) => {
    try {
      res.json(await service.listForUser(req.user!));
    } catch (err) {
      next(err);
    }
  };

  const getByPatientCode: RequestHandler = async (req, res, next) => {
    try {
      res.json(await service.getByPatientCode(req.user!, req.params.patientCode));
    } catch (err) {
      next(err);
    }
  };

  const saveDraft: RequestHandler = async (req, res, next) => {
    try {
      const body = draftSchema.parse(req.body);
      res.json(await service.saveDraft(req.user!, req.params.patientCode, body));
    } catch (err) {
      next(err);
    }
  };

  const submit: RequestHandler = async (req, res, next) => {
    try {
      const body = submitSchema.parse(req.body);
      res.json(await service.submit(req.user!, req.params.patientCode, body));
    } catch (err) {
      next(err);
    }
  };

  return { list, getByPatientCode, saveDraft, submit };
}
