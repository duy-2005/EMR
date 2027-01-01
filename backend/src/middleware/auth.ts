import { RequestHandler } from 'express';
import { EmrRepository } from '../shared/repository';
import { UserProfile } from '../shared/types';

declare global {
  namespace Express {
    interface Request {
      user?: UserProfile;
    }
  }
}

export function createAuthMiddleware(repo: EmrRepository): RequestHandler {
  return async (req, res, next) => {
    try {
      const header = req.headers.authorization || '';
      const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
      if (!token) {
        res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục.' });
        return;
      }
      const user = await repo.verifyToken(token);
      if (!user) {
        res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
        return;
      }
      req.user = user;
      next();
    } catch (err) {
      next(err);
    }
  };
}
