import { pool } from '../../config/database.js';
import { AppError } from '../../errors/AppError.js';

export async function listCategories() {
  const { rows } = await pool.query('SELECT * FROM faq_categories ORDER BY name ASC');
  return rows;
}

export async function listArticles(user, categoryId) {
  const isStaff = ['tecnico', 'admin'].includes(user.role);
  const conditions = [];
  const params = [];

  if (!isStaff) conditions.push(`a.status = 'aprovado'`);
  if (categoryId) {
    params.push(categoryId);
    conditions.push(`a.category_id = $${params.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await pool.query(
    `SELECT a.*, c.name AS category_name, u.name AS author_name,
            COALESCE(SUM(CASE WHEN r.helpful THEN 1 ELSE 0 END), 0)::int AS helpful_count
     FROM faq_articles a
     LEFT JOIN faq_categories c ON c.id = a.category_id
     JOIN users u ON u.id = a.author_id
     LEFT JOIN faq_ratings r ON r.article_id = a.id
     ${where}
     GROUP BY a.id, c.name, u.name
     ORDER BY a.created_at DESC`,
    params
  );
  return rows;
}

export async function createArticle(data, user) {
  const status = user.role === 'admin' ? 'aprovado' : 'pendente';
  const { rows } = await pool.query(
    `INSERT INTO faq_articles (title, content, category_id, author_id, status, approved_by)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [data.title, data.content, data.category_id || null, user.id, status, status === 'aprovado' ? user.id : null]
  );
  return rows[0];
}

export async function approveArticle(id, status, adminUser) {
  const { rows } = await pool.query(
    `UPDATE faq_articles SET status = $1, approved_by = $2, updated_at = NOW()
     WHERE id = $3 RETURNING *`,
    [status, adminUser.id, id]
  );
  if (!rows[0]) throw new AppError('Artigo não encontrado.', 404);
  return rows[0];
}

export async function rateArticle(articleId, helpful, user) {
  const { rows } = await pool.query('SELECT id, status FROM faq_articles WHERE id = $1', [articleId]);
  const article = rows[0];
  if (!article) {
    throw new AppError('Artigo não encontrado.', 404);
  }
  const isStaff = ['tecnico', 'admin'].includes(user.role);
  if (!isStaff && article.status !== 'aprovado') {
    throw new AppError('Artigo não disponível para avaliação.', 403);
  }

  await pool.query(
    `INSERT INTO faq_ratings (article_id, user_id, helpful)
     VALUES ($1, $2, $3)
     ON CONFLICT (article_id, user_id) DO UPDATE SET helpful = EXCLUDED.helpful`,
    [articleId, user.id, helpful]
  );
  return { message: 'Avaliação registrada.' };
}
