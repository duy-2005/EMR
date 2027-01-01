import { RequestHandler } from 'express';
import {
  commitSchema,
  createCdssService,
  evaluateSchema,
  ruleInputSchema,
  rulePatchSchema,
} from './service';

export function createCdssController(service: ReturnType<typeof createCdssService>) {
  const listRules: RequestHandler = async (req, res, next) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      res.json(await service.listRules(q));
    } catch (err) {
      next(err);
    }
  };

  const createRule: RequestHandler = async (req, res, next) => {
    try {
      const body = ruleInputSchema.parse(req.body);
      res.status(201).json(await service.createRule(req.user!, body));
    } catch (err) {
      next(err);
    }
  };

  const updateRule: RequestHandler = async (req, res, next) => {
    try {
      const body = rulePatchSchema.parse(req.body);
      res.json(await service.updateRule(req.user!, req.params.id, body));
    } catch (err) {
      next(err);
    }
  };

  const toggleRule: RequestHandler = async (req, res, next) => {
    try {
      res.json(await service.toggleRule(req.user!, req.params.id));
    } catch (err) {
      next(err);
    }
  };

  const deleteRule: RequestHandler = async (req, res, next) => {
    try {
      res.json(await service.deleteRule(req.user!, req.params.id));
    } catch (err) {
      next(err);
    }
  };

  const evaluate: RequestHandler = async (req, res, next) => {
    try {
      const body = evaluateSchema.parse(req.body);
      res.json(await service.evaluate(req.user!, body));
    } catch (err) {
      next(err);
    }
  };

  const commit: RequestHandler = async (req, res, next) => {
    try {
      const body = commitSchema.parse(req.body);
      res.json(await service.commit(req.user!, body));
    } catch (err) {
      next(err);
    }
  };

  const listLogs: RequestHandler = async (req, res, next) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const mode = typeof req.query.mode === 'string' ? req.query.mode : undefined;
      res.json(await service.listLogs(req.user!, { q, mode }));
    } catch (err) {
      next(err);
    }
  };

  const exportLogsCsv: RequestHandler = async (req, res, next) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : undefined;
      const mode = typeof req.query.mode === 'string' ? req.query.mode : undefined;
      const { filename, csv } = await service.exportLogsCsv(req.user!, { q, mode });
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(csv);
    } catch (err) {
      next(err);
    }
  };

  const clearLogs: RequestHandler = async (_req, res, next) => {
    try {
      res.json(await service.clearLogs());
    } catch (err) {
      next(err);
    }
  };

  return {
    listRules,
    createRule,
    updateRule,
    toggleRule,
    deleteRule,
    evaluate,
    commit,
    listLogs,
    exportLogsCsv,
    clearLogs,
  };
}
