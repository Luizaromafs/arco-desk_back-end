import pg from 'pg';
import bcrypt from 'bcryptjs';
import { env } from './env.js';

const { Pool, Client } = pg;

export const pool = new Pool(env.db);

pool.on('error', (err) => {
  console.error('Erro inesperado no pool PostgreSQL:', err);
});

async function ensureDatabaseExists() {
  const adminClient = new Client({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: 'postgres',
  });

  try {
    await adminClient.connect();
    const { rowCount } = await adminClient.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [env.db.database]
    );
    if (rowCount === 0) {
      if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(env.db.database)) {
        console.warn(`Nome de banco inválido para criação automática: "${env.db.database}"`);
        return;
      }
      await adminClient.query(`CREATE DATABASE "${env.db.database}"`);
      console.log(`Banco "${env.db.database}" criado automaticamente.`);
    }
  } catch (err) {
    console.warn('Não foi possível criar/verificar banco automaticamente:', err.message);
  } finally {
    await adminClient.end().catch(() => {});
  }
}

export async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function initDatabase() {
  await ensureDatabaseExists();

  await pool.query(`
    CREATE TABLE IF NOT EXISTS organizations (
      id SERIAL PRIMARY KEY,
      name VARCHAR(120) NOT NULL UNIQUE,
      active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS roles (
      id SERIAL PRIMARY KEY,
      name VARCHAR(40) NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name VARCHAR(120) NOT NULL,
      email VARCHAR(160) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      role_id INT NOT NULL REFERENCES roles(id),
      organization_id INT REFERENCES organizations(id) ON DELETE SET NULL,
      active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS tickets (
      id SERIAL PRIMARY KEY,
      title VARCHAR(200) NOT NULL,
      description TEXT NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'aberto',
      priority VARCHAR(20) NOT NULL DEFAULT 'media',
      category VARCHAR(80),
      requester_id INT NOT NULL REFERENCES users(id),
      organization_id INT REFERENCES organizations(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      closed_at TIMESTAMPTZ
    );

    CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status);
    CREATE INDEX IF NOT EXISTS idx_tickets_requester ON tickets(requester_id);

    CREATE TABLE IF NOT EXISTS ticket_technicians (
      ticket_id INT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      technician_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (ticket_id, technician_id)
    );

    CREATE TABLE IF NOT EXISTS ticket_status_history (
      id SERIAL PRIMARY KEY,
      ticket_id INT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      changed_by INT NOT NULL REFERENCES users(id),
      from_status VARCHAR(30),
      to_status VARCHAR(30) NOT NULL,
      note TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS ticket_attachments (
      id SERIAL PRIMARY KEY,
      ticket_id INT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      uploaded_by INT NOT NULL REFERENCES users(id),
      filename VARCHAR(255) NOT NULL UNIQUE,
      original_name VARCHAR(255) NOT NULL,
      mime_type VARCHAR(120),
      size_bytes INT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS ticket_messages (
      id SERIAL PRIMARY KEY,
      ticket_id INT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      sender_id INT NOT NULL REFERENCES users(id),
      content TEXT NOT NULL DEFAULT '',
      attachment_filename VARCHAR(255),
      attachment_original_name VARCHAR(255),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_messages_ticket ON ticket_messages(ticket_id, created_at);

    CREATE TABLE IF NOT EXISTS faq_categories (
      id SERIAL PRIMARY KEY,
      name VARCHAR(100) NOT NULL UNIQUE
    );

    CREATE TABLE IF NOT EXISTS faq_articles (
      id SERIAL PRIMARY KEY,
      title VARCHAR(200) NOT NULL,
      content TEXT NOT NULL,
      category_id INT REFERENCES faq_categories(id) ON DELETE SET NULL,
      author_id INT NOT NULL REFERENCES users(id),
      status VARCHAR(20) NOT NULL DEFAULT 'pendente',
      approved_by INT REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS faq_ratings (
      id SERIAL PRIMARY KEY,
      article_id INT NOT NULL REFERENCES faq_articles(id) ON DELETE CASCADE,
      user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      helpful BOOLEAN NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (article_id, user_id)
    );
  `);

  await pool.query(`
    INSERT INTO roles (name) VALUES ('solicitante'), ('tecnico'), ('admin')
    ON CONFLICT (name) DO NOTHING;

    INSERT INTO organizations (name) VALUES ('Arco-Mix Matriz')
    ON CONFLICT (name) DO NOTHING;

    INSERT INTO faq_categories (name) VALUES
      ('Acesso e Senhas'),
      ('PDV e Hardware'),
      ('Rede e Conectividade'),
      ('Sistemas Internos')
    ON CONFLICT (name) DO NOTHING;
  `);

  if (env.seedDevUsers) {
    const hash = await bcrypt.hash('Arco@123', env.bcryptRounds);
    await pool.query(
      `
      INSERT INTO users (name, email, password_hash, role_id, organization_id)
      SELECT u.name, u.email, $1, r.id, o.id
      FROM (VALUES
        ('Admin ArcoDesk', 'admin@arcomix.local', 'admin'),
        ('Técnico Suporte', 'tecnico@arcomix.local', 'tecnico'),
        ('Usuário Solicitante', 'solicitante@arcomix.local', 'solicitante')
      ) AS u(name, email, role_name)
      JOIN roles r ON r.name = u.role_name
      JOIN organizations o ON o.name = 'Arco-Mix Matriz'
      ON CONFLICT (email) DO NOTHING;
      `,
      [hash]
    );
  }
}
