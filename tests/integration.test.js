import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { io as ioClient } from 'socket.io-client';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'segredo-de-teste-com-mais-de-32-caracteres-1234';
process.env.SEED_DEV_USERS = 'true';
process.env.RATE_LIMIT_DISABLED = 'true';

const { initDatabase, pool } = await import('../src/config/database.js');
const { createApp } = await import('../src/app.js');
const { setupSocket } = await import('../src/socket/index.js');

describe('ArcoDesk Backend - Integração (API + PostgreSQL + Socket.IO)', () => {
  let server;
  let io;
  let baseUrl;
  let adminToken;
  let techToken;
  let requesterToken;
  let createdTicketId;
  let createdArticleId;

  async function api(path, options = {}) {
    const res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...(options.headers || {}),
      },
    });
    const data = await res.json().catch(() => null);
    return { status: res.status, data };
  }

  before(async () => {
    await initDatabase();
    await pool.query(`
      TRUNCATE ticket_messages, ticket_attachments, ticket_status_history,
               ticket_technicians, tickets, faq_ratings, faq_articles
      RESTART IDENTITY CASCADE;
    `);

    const app = createApp();
    server = http.createServer(app);
    io = setupSocket(server);
    app.set('io', io);

    await new Promise((resolve) => server.listen(0, resolve));
    const { port } = server.address();
    baseUrl = `http://localhost:${port}`;
  });

  after(async () => {
    if (io) {
      await new Promise((resolve) => io.close(resolve));
    }
    await pool.end();
  });

  it('GET /api/health e /api/docs.json respondem corretamente', async () => {
    const health = await api('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.status, 'ok');

    const docs = await api('/api/docs.json');
    assert.equal(docs.status, 200);
    assert.equal(docs.data.openapi, '3.0.3');
  });

  it('Autentica admin, técnico e solicitante semeados', async () => {
    const admin = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@arcomix.local', password: 'Arco@123' }),
    });
    assert.equal(admin.status, 200);
    adminToken = admin.data.token;

    const tech = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'tecnico@arcomix.local', password: 'Arco@123' }),
    });
    assert.equal(tech.status, 200);
    techToken = tech.data.token;

    const reqUser = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'solicitante@arcomix.local', password: 'Arco@123' }),
    });
    assert.equal(reqUser.status, 200);
    requesterToken = reqUser.data.token;
  });

  it('Bloqueia acesso de solicitante em rota administrativa (RBAC 403)', async () => {
    const res = await api('/api/admin/users', {
      headers: { Authorization: `Bearer ${requesterToken}` },
    });
    assert.equal(res.status, 403);
  });

  it('Cria chamado, voluntaria técnico e valida transição de status', async () => {
    const created = await api('/api/tickets', {
      method: 'POST',
      headers: { Authorization: `Bearer ${requesterToken}` },
      body: JSON.stringify({
        title: 'Erro no PDV 04',
        description: 'O leitor de código de barras parou de responder.',
        priority: 'alta',
        category: 'PDV e Hardware',
      }),
    });
    assert.equal(created.status, 201);
    createdTicketId = created.data.id;

    const invalid = await api(`/api/tickets/${createdTicketId}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${techToken}` },
      body: JSON.stringify({ status: 'resolvido' }),
    });
    assert.equal(invalid.status, 422);

    const valid = await api(`/api/tickets/${createdTicketId}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${techToken}` },
      body: JSON.stringify({ status: 'em_andamento', note: 'Iniciando atendimento' }),
    });
    assert.equal(valid.status, 200);
    assert.equal(valid.data.status, 'em_andamento');

    const vol = await api(`/api/tickets/${createdTicketId}/volunteer`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${techToken}` },
    });
    assert.equal(vol.status, 200);
  });

  it('Entrega mensagem em tempo real via Socket.IO na sala do chamado', async () => {
    const socket = ioClient(baseUrl, { auth: { token: requesterToken } });

    await new Promise((resolve, reject) => {
      socket.on('connect', () => {
        socket.emit('ticket:join', createdTicketId, (ack) => {
          if (ack?.ok) resolve();
          else reject(new Error(ack?.error || 'Falha ao entrar na sala'));
        });
      });
      socket.on('connect_error', reject);
    });

    const messagePromise = new Promise((resolve) => {
      socket.once('message:new', resolve);
    });

    const postMsg = await api(`/api/messages/${createdTicketId}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${techToken}` },
      body: JSON.stringify({ content: 'Estou verificando o cabo USB do PDV.' }),
    });
    assert.equal(postMsg.status, 201);

    const received = await messagePromise;
    assert.equal(received.content, 'Estou verificando o cabo USB do PDV.');
    socket.disconnect();
  });

  it('Executa fluxo de FAQ: técnico cria pendente, admin aprova e solicitante avalia', async () => {
    const created = await api('/api/faq/articles', {
      method: 'POST',
      headers: { Authorization: `Bearer ${techToken}` },
      body: JSON.stringify({
        title: 'Como reiniciar o leitor USB',
        content: 'Desconecte o leitor, aguarde 10 segundos e reconecte em outra porta USB.',
      }),
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.status, 'pendente');
    createdArticleId = created.data.id;

    const approved = await api(`/api/faq/articles/${createdArticleId}/approve`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'aprovado' }),
    });
    assert.equal(approved.status, 200);
    assert.equal(approved.data.status, 'aprovado');

    const rated = await api(`/api/faq/articles/${createdArticleId}/rate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${requesterToken}` },
      body: JSON.stringify({ helpful: true }),
    });
    assert.equal(rated.status, 200);
  });

  it('Rejeita ID inválido com 400 em rotas parametrizadas', async () => {
    const res = await api('/api/tickets/abc', {
      headers: { Authorization: `Bearer ${requesterToken}` },
    });
    assert.equal(res.status, 400);

    const overflow = await api('/api/tickets/99999999999999', {
      headers: { Authorization: `Bearer ${requesterToken}` },
    });
    assert.equal(overflow.status, 400);
  });

  it('Limpa closed_at ao reabrir chamado fechado', async () => {
    const closed = await api(`/api/tickets/${createdTicketId}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${techToken}` },
      body: JSON.stringify({ status: 'fechado', note: 'Encerrando chamado' }),
    });
    assert.equal(closed.status, 200);
    assert.ok(closed.data.closed_at);

    const reopened = await api(`/api/tickets/${createdTicketId}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${techToken}` },
      body: JSON.stringify({ status: 'aberto', note: 'Reabrindo chamado' }),
    });
    assert.equal(reopened.status, 200);
    assert.equal(reopened.data.closed_at, null);
  });

  it('Bloqueia solicitante de avaliar artigo de FAQ pendente', async () => {
    const pending = await api('/api/faq/articles', {
      method: 'POST',
      headers: { Authorization: `Bearer ${techToken}` },
      body: JSON.stringify({
        title: 'Artigo pendente de revisão',
        content: 'Conteúdo aguardando aprovação administrativa.',
      }),
    });
    assert.equal(pending.status, 201);
    assert.equal(pending.data.status, 'pendente');

    const rateRes = await api(`/api/faq/articles/${pending.data.id}/rate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${requesterToken}` },
      body: JSON.stringify({ helpful: true }),
    });
    assert.equal(rateRes.status, 403);
  });
});
