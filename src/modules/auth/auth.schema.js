import { z } from 'zod';
import { optionalNullablePositiveIntId } from '../../utils/schemas.js';

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(72),
  organization_id: optionalNullablePositiveIntId,
});

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});
