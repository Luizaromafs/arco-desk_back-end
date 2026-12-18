import { z } from 'zod';

export const updateUserRoleSchema = z.object({
  role: z.enum(['solicitante', 'tecnico', 'admin']),
});

export const createOrgSchema = z.object({
  name: z.string().trim().min(2).max(120),
});
