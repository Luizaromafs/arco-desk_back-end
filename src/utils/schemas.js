import { z } from 'zod';

export const MAX_PG_INT = 2147483647;

export const positiveIntId = z.preprocess(
  (val) => {
    if (typeof val === 'boolean' || val === null || val === undefined) return val;
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (!/^\d+$/.test(trimmed)) return val;
      return Number(trimmed);
    }
    return val;
  },
  z.number().int().min(1).max(MAX_PG_INT)
);

export const optionalNullablePositiveIntId = z.preprocess(
  (val) => (val === '' || val === null || val === undefined ? null : val),
  positiveIntId.nullable()
).optional();

export const idParamSchema = z.object({ id: positiveIntId });
export const ticketIdParamSchema = z.object({ ticketId: positiveIntId });
export const attachmentParamsSchema = z.object({
  id: positiveIntId,
  attachmentId: positiveIntId,
});
