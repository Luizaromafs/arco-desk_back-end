import { z } from 'zod';

export const createMessageSchema = z.object({
  content: z.string().trim().max(5000).optional().default(''),
});
