import { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../shared/local-repository';

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  if (err instanceof ZodError) {
    const first = err.errors[0];
    res.status(400).json({
      error: first ? `${first.path.join('.') || 'Dữ liệu'}: ${first.message}` : 'Dữ liệu không hợp lệ.',
      details: err.errors,
    });
    return;
  }
  console.error('[EMR-HUP API Error]', err);
  res.status(500).json({ error: 'Lỗi máy chủ nội bộ.' });
};
