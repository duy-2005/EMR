import { RequestHandler } from 'express';
import {
  addNoteSchema,
  createPracticeService,
  startPracticeSchema,
  updatePracticeLabsSchema,
  updatePracticeProfileSchema,
} from './service';

export function createPracticeController(service: ReturnType<typeof createPracticeService>) {
  const startAtFrame: RequestHandler = async (req, res, next) => {
    try {
      const body = startPracticeSchema.parse(req.body);
      const data = await service.startAtFrame(req.user!, req.params.patientCode, body.frameIndex);
      res.json(data);
    } catch (err) {
      next(err);
    }
  };

  const reset: RequestHandler = async (req, res, next) => {
    try {
      const resetAll = req.query.resetAll === 'true';
      const data = await service.reset(req.user!, req.params.patientCode, resetAll);
      res.json(data);
    } catch (err) {
      next(err);
    }
  };

  const updateProfile: RequestHandler = async (req, res, next) => {
    try {
      const body = updatePracticeProfileSchema.parse(req.body);
      const data = await service.updateProfile(req.user!, req.params.patientCode, body);
      res.json(data);
    } catch (err) {
      next(err);
    }
  };

  const updateLabs: RequestHandler = async (req, res, next) => {
    try {
      const body = updatePracticeLabsSchema.parse(req.body);
      const data = await service.updateLabs(req.user!, req.params.patientCode, body.labs);
      res.json(data);
    } catch (err) {
      next(err);
    }
  };

  const addNote: RequestHandler = async (req, res, next) => {
    try {
      const body = addNoteSchema.parse(req.body);
      const data = await service.addNote(req.user!, req.params.patientCode, body.a, body.b);
      res.json(data);
    } catch (err) {
      next(err);
    }
  };

  const stopMed: RequestHandler = async (req, res, next) => {
    try {
      const medIndex = Number(req.params.medIndex);
      const data = await service.stopMed(req.user!, req.params.patientCode, medIndex);
      res.json(data);
    } catch (err) {
      next(err);
    }
  };

  return { startAtFrame, reset, updateProfile, updateLabs, addNote, stopMed };
}
