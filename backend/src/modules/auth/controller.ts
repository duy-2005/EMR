import { RequestHandler } from 'express';
import {
  createAuthService,
  guestSchema,
  lecturerLoginSchema,
  switchModeSchema,
} from './service';

export function createAuthController(service: ReturnType<typeof createAuthService>) {
  const me: RequestHandler = async (req, res) => {
    res.json({ user: req.user });
  };

  const guest: RequestHandler = async (req, res, next) => {
    try {
      const body = guestSchema.parse(req.body || {});
      res.json(await service.guest(body));
    } catch (err) {
      next(err);
    }
  };

  const switchMode: RequestHandler = async (req, res, next) => {
    try {
      const body = switchModeSchema.parse(req.body);
      res.json(await service.switchMode(req.user!.id, body));
    } catch (err) {
      next(err);
    }
  };

  const lecturerLogin: RequestHandler = async (req, res, next) => {
    try {
      const body = lecturerLoginSchema.parse(req.body);
      res.json(await service.lecturerLogin(body));
    } catch (err) {
      next(err);
    }
  };

  return { me, guest, switchMode, lecturerLogin };
}
