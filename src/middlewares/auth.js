import jwt from 'jsonwebtoken';
import { pool } from '../config/database.js';
import { env } from '../config/env.js';
import { AppError } from '../errors/AppError.js';

export async function verifyTokenAndLoadUser(token) {
  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw new AppError('Token inválido ou expirado.', 401);
  }

  if (!Number.isInteger(payload?.id)) {
    throw new AppError('Token inválido ou expirado.', 401);
  }

  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email, u.active, u.organization_id, r.name AS role
     FROM users u
     JOIN roles r ON r.id = u.role_id
     WHERE u.id = $1`,
    [payload.id]
  );

  const user = rows[0];
  if (!user || !user.active) {
    throw new AppError('Usuário inativo ou sessão inválida.', 401);
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    organization_id: user.organization_id,
  };
}

export async function authenticate(req, _res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return next(new AppError('Token não fornecido.', 401));
  }

  try {
    req.user = await verifyTokenAndLoadUser(header.slice(7));
    return next();
  } catch (err) {
    return next(err);
  }
}

export function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return next(new AppError('Sem permissão para executar esta ação.', 403));
    }
    return next();
  };
}
