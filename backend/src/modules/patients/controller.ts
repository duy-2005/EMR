import { RequestHandler } from 'express';
import { PatientFilterParams } from '../../shared/types';
import {
  createPatientSchema,
  createPatientsService,
  pacsUploadSchema,
  updatePatientSchema,
} from './service';

function parseFilterQuery(query: Record<string, unknown>): PatientFilterParams {
  const labIdxRaw = query.labIndex;
  const labIndex =
    labIdxRaw !== undefined && labIdxRaw !== '' ? Number(labIdxRaw) : undefined;
  return {
    q: typeof query.q === 'string' ? query.q : undefined,
    dxq: typeof query.dxq === 'string' ? query.dxq : undefined,
    scope:
      query.scope === 'main' || query.scope === 'comorbid' || query.scope === 'all'
        ? query.scope
        : 'all',
    mq: typeof query.mq === 'string' ? query.mq : undefined,
    state:
      query.state === 'active' || query.state === 'discharged' || query.state === 'all'
        ? query.state
        : 'all',
    admitDate: typeof query.admitDate === 'string' ? query.admitDate : undefined,
    dischargeDate: typeof query.dischargeDate === 'string' ? query.dischargeDate : undefined,
    ageMin: typeof query.ageMin === 'string' ? query.ageMin : undefined,
    ageMax: typeof query.ageMax === 'string' ? query.ageMax : undefined,
    weekMin: typeof query.weekMin === 'string' ? query.weekMin : undefined,
    weekMax: typeof query.weekMax === 'string' ? query.weekMax : undefined,
    labIndex,
    labMin: typeof query.labMin === 'string' ? query.labMin : undefined,
    labMax: typeof query.labMax === 'string' ? query.labMax : undefined,
  };
}

export function createPatientsController(service: ReturnType<typeof createPatientsService>) {
  const list: RequestHandler = async (req, res, next) => {
    try {
      const data = await service.list(parseFilterQuery(req.query));
      res.json(data);
    } catch (err) {
      next(err);
    }
  };

  const getByCode: RequestHandler = async (req, res, next) => {
    try {
      const data = await service.getByCode(req.params.code, req.user!.id);
      res.json(data);
    } catch (err) {
      next(err);
    }
  };

  const exportCsv: RequestHandler = async (req, res, next) => {
    try {
      const { filename, csv } = await service.exportCsv(parseFilterQuery(req.query));
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(csv);
    } catch (err) {
      next(err);
    }
  };

  const create: RequestHandler = async (req, res, next) => {
    try {
      const body = createPatientSchema.parse(req.body);
      res.status(201).json(await service.create(body));
    } catch (err) {
      next(err);
    }
  };

  const update: RequestHandler = async (req, res, next) => {
    try {
      const body = updatePatientSchema.parse(req.body);
      res.json(await service.update(req.params.code, body));
    } catch (err) {
      next(err);
    }
  };

  const remove: RequestHandler = async (req, res, next) => {
    try {
      res.json(await service.remove(req.params.code));
    } catch (err) {
      next(err);
    }
  };

  const uploadPacs: RequestHandler = async (req, res, next) => {
    try {
      const body = pacsUploadSchema.parse(req.body);
      res.status(201).json(await service.uploadPacsImage(body));
    } catch (err) {
      next(err);
    }
  };

  return { list, getByCode, exportCsv, create, update, remove, uploadPacs };
}
