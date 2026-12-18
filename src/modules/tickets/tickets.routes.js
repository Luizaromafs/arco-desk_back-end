import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { authenticate, authorize } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { upload } from '../../middlewares/upload.js';
import { attachmentParamsSchema, idParamSchema } from '../../utils/schemas.js';
import {
  createTicketSchema,
  listTicketsQuerySchema,
  updateStatusSchema,
} from './tickets.schema.js';
import * as ticketsService from './tickets.service.js';

const router = Router();
router.use(authenticate);

router.get('/', validate(listTicketsQuerySchema, 'query'), asyncHandler(async (req, res) => {
  res.json(await ticketsService.listTickets(req.user, req.query));
}));

router.get('/:id', validate(idParamSchema, 'params'), asyncHandler(async (req, res) => {
  res.json(await ticketsService.getTicketById(req.params.id, req.user));
}));

router.post('/', upload.array('attachments', 5), validate(createTicketSchema), asyncHandler(async (req, res) => {
  res.status(201).json(await ticketsService.createTicket(req.body, req.user, req.files));
}));

router.patch(
  '/:id/status',
  authorize('tecnico', 'admin'),
  validate(idParamSchema, 'params'),
  validate(updateStatusSchema),
  asyncHandler(async (req, res) => {
    const ticket = await ticketsService.changeStatus(req.params.id, req.body, req.user);
    req.app.get('io')?.to(`ticket:${ticket.id}`).emit('ticket:status_changed', ticket);
    res.json(ticket);
  })
);

router.post('/:id/volunteer', authorize('tecnico', 'admin'), validate(idParamSchema, 'params'), asyncHandler(async (req, res) => {
  res.json(await ticketsService.volunteer(req.params.id, req.user));
}));

router.get('/:id/attachments/:attachmentId/download', validate(attachmentParamsSchema, 'params'), asyncHandler(async (req, res, next) => {
  const { filePath, originalName } = await ticketsService.getAttachmentForDownload(
    req.params.id,
    req.params.attachmentId,
    req.user
  );
  res.download(filePath, originalName, (err) => {
    if (err && !res.headersSent) {
      next(err);
    }
  });
}));

export default router;
