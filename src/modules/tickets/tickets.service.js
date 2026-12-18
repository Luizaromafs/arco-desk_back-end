import path from 'path';
import fs from 'fs';
import { pool, withTransaction } from '../../config/database.js';
import { env } from '../../config/env.js';
import { AppError } from '../../errors/AppError.js';
import { sanitizeOriginalName } from '../../middlewares/upload.js';

export function escapeLikePattern(str) {
  return String(str).replace(/[\\%_]/g, '\\$&');
}

export function resolveSafeUploadPath(uploadDir, filename) {
  const rawName = String(filename || '');
  if (!rawName || rawName === '.' || rawName === '..') {
    return null;
  }
  const baseName = path.basename(rawName);
  if (!baseName || baseName === '.' || baseName === '..' || baseName !== rawName) {
    return null;
  }
  const uploadRoot = path.resolve(uploadDir);
  const safePath = path.resolve(uploadRoot, baseName);
  const relative = path.relative(uploadRoot, safePath);
  if (!relative || relative === '.' || relative === '..' || relative.startsWith('..') || path.isAbsolute(relative)) {
    return null;
  }
  try {
    if (!fs.existsSync(safePath) || !fs.statSync(safePath).isFile()) {
      return null;
    }
  } catch {
    return null;
  }
  return safePath;
}

const ALLOWED_TRANSITIONS = {
  aberto: ['em_andamento', 'aguardando_usuario', 'fechado'],
  em_andamento: ['aguardando_usuario', 'resolvido', 'fechado'],
  aguardando_usuario: ['em_andamento', 'resolvido', 'fechado'],
  resolvido: ['em_andamento', 'fechado'],
  fechado: ['aberto'],
};

const isStaff = (user) => ['tecnico', 'admin'].includes(user.role);

export async function assertTicketAccess(ticketId, user) {
  const { rows } = await pool.query('SELECT * FROM tickets WHERE id = $1', [ticketId]);
  const ticket = rows[0];
  if (!ticket) throw new AppError('Chamado não encontrado.', 404);
  if (!isStaff(user) && ticket.requester_id !== user.id) {
    throw new AppError('Você não tem acesso a este chamado.', 403);
  }
  return ticket;
}

export async function listTickets(user, { status, priority, search, page, limit }) {
  const conditions = [];
  const params = [];

  if (!isStaff(user)) {
    params.push(user.id);
    conditions.push(`t.requester_id = $${params.length}`);
  }
  if (status) {
    params.push(status);
    conditions.push(`t.status = $${params.length}`);
  }
  if (priority) {
    params.push(priority);
    conditions.push(`t.priority = $${params.length}`);
  }
  if (search) {
    params.push(`%${escapeLikePattern(search)}%`);
    conditions.push(`(t.title ILIKE $${params.length} ESCAPE '\\' OR t.description ILIKE $${params.length} ESCAPE '\\')`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const offset = (page - 1) * limit;

  const countRes = await pool.query(`SELECT COUNT(*)::int AS total FROM tickets t ${where}`, params);

  params.push(limit, offset);
  const { rows } = await pool.query(
    `SELECT t.*,
            u.name AS requester_name,
            COALESCE(
              json_agg(DISTINCT jsonb_build_object('id', tech.id, 'name', tech.name))
              FILTER (WHERE tech.id IS NOT NULL), '[]'
            ) AS technicians
     FROM tickets t
     JOIN users u ON u.id = t.requester_id
     LEFT JOIN ticket_technicians tt ON tt.ticket_id = t.id
     LEFT JOIN users tech ON tech.id = tt.technician_id
     ${where}
     GROUP BY t.id, u.name
     ORDER BY t.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return {
    data: rows,
    pagination: { page, limit, total: countRes.rows[0].total },
  };
}

export async function getTicketById(ticketId, user) {
  await assertTicketAccess(ticketId, user);
  const { rows } = await pool.query(
    `SELECT t.*, u.name AS requester_name,
            COALESCE(
              json_agg(DISTINCT jsonb_build_object('id', tech.id, 'name', tech.name))
              FILTER (WHERE tech.id IS NOT NULL), '[]'
            ) AS technicians
     FROM tickets t
     JOIN users u ON u.id = t.requester_id
     LEFT JOIN ticket_technicians tt ON tt.ticket_id = t.id
     LEFT JOIN users tech ON tech.id = tt.technician_id
     WHERE t.id = $1
     GROUP BY t.id, u.name`,
    [ticketId]
  );

  const attachments = await pool.query(
    `SELECT id, original_name, mime_type, size_bytes, created_at
     FROM ticket_attachments WHERE ticket_id = $1 ORDER BY created_at ASC`,
    [ticketId]
  );

  const history = await pool.query(
    `SELECT h.from_status, h.to_status, h.note, h.created_at, u.name AS changed_by_name
     FROM ticket_status_history h
     JOIN users u ON u.id = h.changed_by
     WHERE h.ticket_id = $1 ORDER BY h.created_at ASC`,
    [ticketId]
  );

  return { ...rows[0], attachments: attachments.rows, history: history.rows };
}

export async function createTicket(data, user, files = []) {
  return withTransaction(async (client) => {
    const organizationId = data.organization_id !== undefined
      ? data.organization_id
      : (user.organization_id ?? null);
    const { rows } = await client.query(
      `INSERT INTO tickets (title, description, priority, category, requester_id, organization_id)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [data.title, data.description, data.priority, data.category || null, user.id, organizationId]
    );
    const ticket = rows[0];

    await client.query(
      `INSERT INTO ticket_status_history (ticket_id, changed_by, from_status, to_status, note)
       VALUES ($1, $2, NULL, 'aberto', 'Chamado aberto')`,
      [ticket.id, user.id]
    );

    for (const file of files) {
      await client.query(
        `INSERT INTO ticket_attachments (ticket_id, uploaded_by, filename, original_name, mime_type, size_bytes)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [ticket.id, user.id, file.filename, sanitizeOriginalName(file.originalname), file.mimetype, file.size]
      );
    }

    return ticket;
  });
}

export async function changeStatus(ticketId, { status, note }, user) {
  return withTransaction(async (client) => {
    const { rows } = await client.query('SELECT * FROM tickets WHERE id = $1 FOR UPDATE', [ticketId]);
    const ticket = rows[0];
    if (!ticket) throw new AppError('Chamado não encontrado.', 404);

    if (ticket.status === status) return ticket;

    const allowed = ALLOWED_TRANSITIONS[ticket.status] || [];
    if (!allowed.includes(status)) {
      throw new AppError(
        `Transição inválida de "${ticket.status}" para "${status}". Permitidas: ${allowed.join(', ')}`,
        422
      );
    }

    const updated = await client.query(
      `UPDATE tickets
       SET status = $1,
           updated_at = NOW(),
           closed_at = CASE WHEN $1 = 'fechado' THEN NOW() ELSE NULL END
       WHERE id = $2 RETURNING *`,
      [status, ticketId]
    );

    await client.query(
      `INSERT INTO ticket_status_history (ticket_id, changed_by, from_status, to_status, note)
       VALUES ($1, $2, $3, $4, $5)`,
      [ticketId, user.id, ticket.status, status, note || null]
    );

    return updated.rows[0];
  });
}

export async function volunteer(ticketId, user) {
  await assertTicketAccess(ticketId, user);
  await pool.query(
    `INSERT INTO ticket_technicians (ticket_id, technician_id)
     VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [ticketId, user.id]
  );
  return { message: 'Técnico vinculado ao chamado.' };
}

export async function getAttachmentForDownload(ticketId, attachmentId, user) {
  await assertTicketAccess(ticketId, user);
  const { rows } = await pool.query(
    'SELECT * FROM ticket_attachments WHERE id = $1 AND ticket_id = $2',
    [attachmentId, ticketId]
  );
  const att = rows[0];
  if (!att) throw new AppError('Anexo não encontrado.', 404);

  const safePath = resolveSafeUploadPath(env.uploadDir, att.filename);
  if (!safePath) {
    throw new AppError('Arquivo físico não encontrado no servidor.', 404);
  }
  return { filePath: safePath, originalName: sanitizeOriginalName(att.original_name) };
}
