import { z } from 'zod';
import { optionalNullablePositiveIntId, positiveIntId } from '../../utils/schemas.js';

export const createArticleSchema = z.object({
  title: z.string().trim().min(3).max(200),
  content: z.string().trim().min(10).max(20000),
  category_id: optionalNullablePositiveIntId,
});

export const listArticlesQuerySchema = z.object({
  category_id: z.preprocess(
    (val) => (val === '' ? undefined : val),
    positiveIntId.optional()
  ),
});

export const approveArticleSchema = z.object({
  status: z.enum(['aprovado', 'rejeitado']),
});

export const rateArticleSchema = z.object({
  helpful: z.boolean(),
});
