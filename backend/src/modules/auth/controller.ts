import { RequestHandler } from 'express';
import {
  createAuthService,
  guestSchema,
  lecturerLoginSchema,
  loginSchema,
  registerSchema,
  switchModeSchema,
  updateProfileSchema,
} from './service';

export function createAuthController(service: ReturnType<typeof createAuthService>) {
  const register: RequestHandler = async (req, res, next) => {
    try {
      const body = registerSchema.parse(req.body);
      const session = await service.register(body);
      res.status(201).json(session);
    } catch (err) {
      next(err);
    }
  };

  const login: RequestHandler = async (req, res, next) => {
    try {
      const body = loginSchema.parse(req.body);
      const session = await service.login(body);
      res.json(session);
    } catch (err) {
      next(err);
    }
  };

  const logout: RequestHandler = async (_req, res) => {
    res.json({ ok: true });
  };

  const me: RequestHandler = async (req, res) => {
    res.json({ user: req.user });
  };

  const updateMe: RequestHandler = async (req, res, next) => {
    try {
      const body = updateProfileSchema.parse(req.body);
      const user = await service.updateMe(req.user!.id, body);
      res.json({ user });
    } catch (err) {
      next(err);
    }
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

  return { register, login, logout, me, updateMe, guest, switchMode, lecturerLogin };
}
