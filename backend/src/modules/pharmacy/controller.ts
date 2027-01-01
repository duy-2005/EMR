import { RequestHandler } from 'express';
import { StockQueryParams } from '../../shared/types';
import { createPharmacyService } from './service';

function parseStockQuery(query: Record<string, unknown>): StockQueryParams {
  const flag =
    query.flag === 'missing_active' || query.flag === 'duplicate_code'
      ? query.flag
      : 'all';
  return {
    q: typeof query.q === 'string' ? query.q : undefined,
    warehouse: typeof query.warehouse === 'string' ? query.warehouse : undefined,
    category: typeof query.category === 'string' ? query.category : undefined,
    family: typeof query.family === 'string' ? query.family : undefined,
    flag,
    page: query.page !== undefined ? Number(query.page) : 0,
    limit: query.limit !== undefined ? Number(query.limit) : 20,
  };
}

export function createPharmacyController(service: ReturnType<typeof createPharmacyService>) {
  const meta: RequestHandler = async (_req, res, next) => {
    try {
      res.json(await service.getMeta());
    } catch (err) {
      next(err);
    }
  };

  const stock: RequestHandler = async (req, res, next) => {
    try {
      res.json(await service.searchStock(parseStockQuery(req.query), false));
    } catch (err) {
      next(err);
    }
  };

  const lookup: RequestHandler = async (req, res, next) => {
    try {
      res.json(await service.searchStock(parseStockQuery(req.query), true));
    } catch (err) {
      next(err);
    }
  };

  return { meta, stock, lookup };
}
