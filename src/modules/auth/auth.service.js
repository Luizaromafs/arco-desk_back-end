import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from '../../config/database.js';
import { env } from '../../config/env.js';
import { AppError } from '../../errors/AppError.js';

const DUMMY_PASSWORD_HASH = bcrypt.hashSync('arcodesk-timing-guard', env.bcryptRounds);

export async function register({ name, email, password, organization_id }) {
  const hash = await bcrypt.hash(password, env.bcryptRounds);
  const { rows } = await pool.query(
    `INSERT INTO users (name, email, password_hash, role_id, organization_id)
     VALUES ($1, $2, $3, (SELECT id FROM roles WHERE name = 'solicitante'), $4)
     RETURNING id, name, email, organization_id, created_at`,
    [name, email.toLowerCase(), hash, organization_id || null]
  );
  return rows[0];
}

export async function login({ email, password }) {
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email, u.password_hash, u.active, u.organization_id, r.name AS role
     FROM users u
     JOIN roles r ON r.id = u.role_id
     WHERE u.email = $1`,
    [email.toLowerCase()]
  );

  const user = rows[0];
  const valid = await bcrypt.compare(password, user ? user.password_hash : DUMMY_PASSWORD_HASH);
  if (!user || !user.active || !valid) {
    throw new AppError('Credenciais inválidas.', 401);
  }

  const token = jwt.sign(
    { id: user.id, name: user.name, email: user.email, role: user.role },
    env.jwtSecret,
    { algorithm: 'HS256', expiresIn: env.jwtExpiresIn }
  );

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      organization_id: user.organization_id,
    },
  };
}

export async function getProfile(userId) {
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email, u.organization_id, r.name AS role, o.name AS organization_name
     FROM users u
     JOIN roles r ON r.id = u.role_id
     LEFT JOIN organizations o ON o.id = u.organization_id
     WHERE u.id = $1 AND u.active = TRUE`,
    [userId]
  );
  if (!rows[0]) throw new AppError('Usuário não encontrado.', 404);
  return rows[0];
}
