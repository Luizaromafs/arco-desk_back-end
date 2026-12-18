import { env } from './env.js';
import { AppError } from '../errors/AppError.js';

export function corsOriginValidator(origin, cb) {
  if (origin === undefined) {
    return cb(null, true);
  }
  if (origin === 'null' || origin === '') {
    if (env.corsAllowNullOrigin) {
      return cb(null, true);
    }
    return cb(new AppError('Origem não permitida pelo CORS.', 403));
  }
  if (env.corsOrigins.includes(origin)) {
    return cb(null, true);
  }
  return cb(new AppError('Origem não permitida pelo CORS.', 403));
}
