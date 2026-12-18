import { Router } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { authenticate } from '../../middlewares/auth.js';
import { upload } from '../../middlewares/upload.js';
import { validate } from '../../middlewares/validate.js';
import { ticketIdParamSchema } from '../../utils/schemas.js';
import { assertTicketAccess } from '../tickets/tickets.service.js';
import { createMessageSchema } from './messages.schema.js';
import * as messagesService from './messages.service.js';

const router = Router();
router.use(authenticate);

router.get('/:ticketId', validate(ticketIdParamSchema, 'params'), asyncHandler(async (req, res) => {
  res.json(await messagesService.listMessages(req.params.ticketId, req.user));
}));

router.post(
  '/:ticketId',
  validate(ticketIdParamSchema, 'params'),
  asyncHandler(async (req, _res, next) => {
    await assertTicketAccess(req.params.ticketId, req.user);
    next();
  }),
  upload.single('attachment'),
  validate(createMessageSchema),
  asyncHandler(async (req, res) => {
    const ticketId = req.params.ticketId;
    const msg = await messagesService.createMessage(ticketId, req.body.content, req.file, req.user, {
      skipAccessCheck: true,
    });
    req.app.get('io')?.to(`ticket:${ticketId}`).emit('message:new', msg);
    res.status(201).json(msg);
  })
);

export default router;
