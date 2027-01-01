import { RequestHandler } from 'express';
import { createInstructorService, gradeSchema } from './service';

export function createInstructorController(service: ReturnType<typeof createInstructorService>) {
  const listSubmissions: RequestHandler = async (req, res, next) => {
    try {
      res.json(
        await service.listSubmissions({
          className: typeof req.query.className === 'string' ? req.query.className : undefined,
          patientCode: typeof req.query.patientCode === 'string' ? req.query.patientCode : undefined,
          status: typeof req.query.status === 'string' ? req.query.status : undefined,
          q: typeof req.query.q === 'string' ? req.query.q : undefined,
        })
      );
    } catch (err) {
      next(err);
    }
  };

  const grade: RequestHandler = async (req, res, next) => {
    try {
      const body = gradeSchema.parse(req.body);
      res.json(await service.grade(req.user!, req.params.id, body));
    } catch (err) {
      next(err);
    }
  };

  const stats: RequestHandler = async (_req, res, next) => {
    try {
      res.json(await service.getStats());
    } catch (err) {
      next(err);
    }
  };

  return { listSubmissions, grade, stats };
}
