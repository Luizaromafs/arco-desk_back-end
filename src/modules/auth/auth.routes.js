import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validate } from '../../middlewares/validate.js';
import { authenticate } from '../../middlewares/auth.js';
import { authLimiter } from '../../middlewares/rateLimiter.js';
import { loginSchema, registerSchema } from './auth.schema.js';
import * as authService from './auth.service.js';

const router = Router();

router.post('/register', authLimiter, validate(registerSchema), asyncHandler(async (req, res) => {
  res.status(201).json(await authService.register(req.body));
}));

router.post('/login', authLimiter, validate(loginSchema), asyncHandler(async (req, res) => {
  res.json(await authService.login(req.body));
}));

router.get('/me', authenticate, asyncHandler(async (req, res) => {
  res.json(await authService.getProfile(req.user.id));
}));

export default router;
