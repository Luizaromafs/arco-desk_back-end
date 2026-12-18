import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DB_HOST: z.string().default('localhost'),
  DB_PORT: z.coerce.number().int().positive().default(5432),
  DB_USER: z.string().default('postgres'),
  DB_PASSWORD: z.string().default(''),
  DB_NAME: z
    .string()
    .regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/, 'Nome do banco deve conter apenas letras, números e underline')
    .default('arcomix_db'),
  DB_NAME_TEST: z
    .string()
    .regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/, 'Nome do banco deve conter apenas letras, números e underline')
    .default('arcodesk_test'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET deve ter no mínimo 16 caracteres'),
  JWT_EXPIRES_IN: z.string().default('8h'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(8).max(14).default(12),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  CORS_ALLOW_NULL_ORIGIN: z.enum(['true', 'false']).default('false'),
  RATE_LIMIT_DISABLED: z.enum(['true', 'false']).default('false'),
  SEED_DEV_USERS: z.enum(['true', 'false']).default('false'),
  TRUST_PROXY: z.string().default('false'),
  UPLOAD_DIR: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Variáveis de ambiente inválidas:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const data = parsed.data;
const isProd = data.NODE_ENV === 'production';

function parseTrustProxy(value) {
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (/^\d+$/.test(value)) return Number(value);
  return false;
}

if (isProd && data.JWT_SECRET.length < 32) {
  throw new Error('Em produção, JWT_SECRET deve ter pelo menos 32 caracteres.');
}

export const env = {
  nodeEnv: data.NODE_ENV,
  isProd,
  isTest: data.NODE_ENV === 'test',
  port: data.PORT,
  db: {
    host: data.DB_HOST,
    port: data.DB_PORT,
    user: data.DB_USER,
    password: data.DB_PASSWORD,
    database: data.NODE_ENV === 'test' ? data.DB_NAME_TEST : data.DB_NAME,
    max: 20,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  },
  jwtSecret: data.JWT_SECRET,
  jwtExpiresIn: data.JWT_EXPIRES_IN,
  bcryptRounds: data.BCRYPT_ROUNDS,
  corsOrigins: data.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean),
  corsAllowNullOrigin: data.CORS_ALLOW_NULL_ORIGIN === 'true',
  rateLimitDisabled: data.RATE_LIMIT_DISABLED === 'true',
  seedDevUsers: data.SEED_DEV_USERS === 'true' && !isProd,
  trustProxy: parseTrustProxy(data.TRUST_PROXY),
  uploadDir: data.UPLOAD_DIR
    ? path.resolve(data.UPLOAD_DIR)
    : path.resolve(process.cwd(), 'uploads'),
};
