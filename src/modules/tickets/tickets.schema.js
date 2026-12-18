import { z } from 'zod';
import { optionalNullablePositiveIntId } from '../../utils/schemas.js';

export const TICKET_STATUSES = [
  'aberto',
  'em_andamento',
  'aguardando_usuario',
  'resolvido',
  'fechado',
];

export const createTicketSchema = z.object({
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().min(5).max(10000),
  priority: z.enum(['baixa', 'media', 'alta', 'urgente']).default('media'),
  category: z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
    z.string().trim().max(80).nullable().optional()
  ),
  organization_id: optionalNullablePositiveIntId,
});

export const updateStatusSchema = z.object({
  status: z.enum(TICKET_STATUSES),
  note: z.string().trim().max(500).optional(),
});

export const listTicketsQuerySchema = z.object({
  status: z.enum(TICKET_STATUSES).optional(),
  priority: z.enum(['baixa', 'media', 'alta', 'urgente']).optional(),
  search: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
