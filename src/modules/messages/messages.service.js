import { pool } from '../../config/database.js';
import { AppError } from '../../errors/AppError.js';
import { assertTicketAccess } from '../tickets/tickets.service.js';
import { sanitizeOriginalName } from '../../middlewares/upload.js';

export async function listMessages(ticketId, user) {
  await assertTicketAccess(ticketId, user);
  const { rows } = await pool.query(
    `SELECT m.*, u.name AS sender_name, r.name AS sender_role
     FROM ticket_messages m
     JOIN users u ON u.id = m.sender_id
     JOIN roles r ON r.id = u.role_id
     WHERE m.ticket_id = $1
     ORDER BY m.created_at ASC`,
    [ticketId]
  );
  return rows;
}

export async function createMessage(ticketId, content, file, user, { skipAccessCheck = false } = {}) {
  if (!skipAccessCheck) {
    await assertTicketAccess(ticketId, user);
  }
  const cleanContent = typeof content === 'string' ? content.trim() : '';
  if (!cleanContent && !file) {
    throw new AppError('Envie uma mensagem ou um anexo.', 400);
  }

  const { rows } = await pool.query(
    `INSERT INTO ticket_messages (ticket_id, sender_id, content, attachment_filename, attachment_original_name)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [
      ticketId,
      user.id,
      cleanContent,
      file?.filename || null,
      file?.originalname ? sanitizeOriginalName(file.originalname) : null,
    ]
  );

  return { ...rows[0], sender_name: user.name, sender_role: user.role };
}
