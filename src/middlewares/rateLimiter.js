import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

const pass = (_req, _res, next) => next();

export const apiLimiter = env.rateLimitDisabled
  ? pass
  : rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 300,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: 'Muitas requisições. Tente novamente em instantes.' },
    });

export const authLimiter = env.rateLimitDisabled
  ? pass
  : rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 25,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: 'Muitas tentativas de autenticação. Aguarde alguns minutos.' },
    });
