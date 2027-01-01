import { RequestHandler } from 'express';
import { bulkDeleteSchema, createInstructorService, gradeSchema } from './service';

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

  const deleteOne: RequestHandler = async (req, res, next) => {
    try {
      res.json(await service.deleteOne(req.params.id));
    } catch (err) {
      next(err);
    }
  };

  const deleteBulk: RequestHandler = async (req, res, next) => {
    try {
      const parsed = bulkDeleteSchema.parse({
        scope: req.query.scope ?? req.body?.scope,
        className: (req.query.className as string) || req.body?.className || undefined,
        patientCode: (req.query.patientCode as string) || req.body?.patientCode || undefined,
      });
      res.json(await service.deleteBulk(parsed));
    } catch (err) {
      next(err);
    }
  };

  const exportCsv: RequestHandler = async (req, res, next) => {
    try {
      const { filename, csv } = await service.exportSubmissionsCsv({
        className: typeof req.query.className === 'string' ? req.query.className : undefined,
        patientCode: typeof req.query.patientCode === 'string' ? req.query.patientCode : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
      });
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(csv);
    } catch (err) {
      next(err);
    }
  };

  return { listSubmissions, grade, stats, deleteOne, deleteBulk, exportCsv };
}
