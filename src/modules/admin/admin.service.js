import { pool, withTransaction } from '../../config/database.js';
import { AppError } from '../../errors/AppError.js';

export async function listUsers() {
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email, u.active, u.created_at, r.name AS role, o.name AS organization
     FROM users u
     JOIN roles r ON r.id = u.role_id
     LEFT JOIN organizations o ON o.id = u.organization_id
     ORDER BY u.name ASC`
  );
  return rows;
}

export async function updateUserRole(userId, role, actorUser) {
  if (actorUser && userId === actorUser.id && role !== 'admin') {
    throw new AppError('Você não pode rebaixar seu próprio cargo de administrador.', 400);
  }

  return withTransaction(async (client) => {
    const existingRes = await client.query(
      `SELECT u.id, u.active, r.name AS role
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.id = $1
       FOR UPDATE OF u`,
      [userId]
    );
    const existing = existingRes.rows[0];
    if (!existing) throw new AppError('Usuário não encontrado.', 404);

    if (existing.role === 'admin' && role !== 'admin') {
      const adminCountRes = await client.query(
        `SELECT COUNT(*)::int AS count
         FROM users u
         JOIN roles r ON r.id = u.role_id
         WHERE r.name = 'admin' AND u.active = TRUE AND u.id <> $1`,
        [userId]
      );
      if (adminCountRes.rows[0].count === 0) {
        throw new AppError('Não é possível remover o último administrador ativo.', 422);
      }
    }

    const { rows } = await client.query(
      `UPDATE users
       SET role_id = (SELECT id FROM roles WHERE name = $1), updated_at = NOW()
       WHERE id = $2
       RETURNING id, name, email`,
      [role, userId]
    );
    return { ...rows[0], role };
  });
}

export async function listOrganizations() {
  const { rows } = await pool.query('SELECT * FROM organizations ORDER BY name ASC');
  return rows;
}

export async function createOrganization(name) {
  const { rows } = await pool.query(
    'INSERT INTO organizations (name) VALUES ($1) RETURNING *',
    [name]
  );
  return rows[0];
}

export async function getDashboardStats() {
  const { rows } = await pool.query(`
    SELECT
      (SELECT COUNT(*)::int FROM tickets) AS total_tickets,
      (SELECT COUNT(*)::int FROM tickets WHERE status = 'aberto') AS open_tickets,
      (SELECT COUNT(*)::int FROM tickets WHERE status = 'em_andamento') AS in_progress_tickets,
      (SELECT COUNT(*)::int FROM faq_articles WHERE status = 'pendente') AS pending_faq_articles,
      (SELECT COUNT(*)::int FROM users WHERE active = TRUE) AS active_users
  `);
  return rows[0];
}
