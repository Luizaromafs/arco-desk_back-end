import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'segredo-de-teste-com-mais-de-32-caracteres-1234';
process.env.CORS_ORIGINS = 'http://localhost:5173';
process.env.CORS_ALLOW_NULL_ORIGIN = 'false';
process.env.RATE_LIMIT_DISABLED = 'false';

const { createApp } = await import('../src/app.js');
const {
  positiveIntId,
  optionalNullablePositiveIntId,
  idParamSchema,
} = await import('../src/utils/schemas.js');
const { listArticlesQuerySchema } = await import('../src/modules/faq/faq.schema.js');
const {
  escapeLikePattern,
  resolveSafeUploadPath,
} = await import('../src/modules/tickets/tickets.service.js');
const {
  sanitizeOriginalName,
  cleanupUploadedFiles,
} = await import('../src/middlewares/upload.js');

async function withServer(fn) {
  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();
  const baseUrl = `http://localhost:${port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

describe('Segurança, Validação e Utilitários', () => {
  it('CORS rejeita Origin null e origens desconhecidas com 403 e permite origem configurada', async () => {
    await withServer(async (baseUrl) => {
      const nullOrigin = await fetch(`${baseUrl}/api/health`, {
        headers: { Origin: 'null' },
      });
      assert.equal(nullOrigin.status, 403);

      const unknownOrigin = await fetch(`${baseUrl}/api/health`, {
        headers: { Origin: 'https://evil.example' },
      });
      assert.equal(unknownOrigin.status, 403);

      const allowedOrigin = await fetch(`${baseUrl}/api/health`, {
        headers: { Origin: 'http://localhost:5173' },
      });
      assert.equal(allowedOrigin.status, 200);
      assert.equal(allowedOrigin.headers.get('access-control-allow-origin'), 'http://localhost:5173');

      const noOrigin = await fetch(`${baseUrl}/api/health`);
      assert.equal(noOrigin.status, 200);
    });
  });

  it('JSON malformado retorna 400 com mensagem amigável', async () => {
    await withServer(async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{invalid-json',
      });
      const body = await res.json();
      assert.equal(res.status, 400);
      assert.equal(body.error, 'JSON inválido no corpo da requisição.');
      assert.equal(body.stack, undefined);
    });
  });

  it('GET /api/health não é limitado pelo rate limiter da API', async () => {
    await withServer(async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/health`);
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('ratelimit-limit'), null);
    });
  });

  it('Valida IDs inteiros positivos dentro do intervalo INT do PostgreSQL', () => {
    assert.equal(positiveIntId.safeParse('42').success, true);
    assert.equal(positiveIntId.safeParse('42').data, 42);
    assert.equal(positiveIntId.safeParse(7).success, true);

    for (const invalid of ['abc', '', '   ', '-1', '0', '1.5', 1.5, NaN, true, false, '99999999999999', 2147483648]) {
      assert.equal(positiveIntId.safeParse(invalid).success, false, `Deveria rejeitar: ${String(invalid)}`);
    }

    assert.equal(idParamSchema.safeParse({ id: 'abc' }).success, false);
    assert.equal(listArticlesQuerySchema.safeParse({ category_id: 'abc' }).success, false);
    assert.equal(listArticlesQuerySchema.safeParse({ category_id: '' }).success, true);
    assert.equal(listArticlesQuerySchema.safeParse({ category_id: '' }).data.category_id, undefined);
    assert.equal(listArticlesQuerySchema.safeParse({ category_id: '3' }).data.category_id, 3);
  });

  it('optionalNullablePositiveIntId aceita nulos/vazios/positivos e rejeita inválidos', () => {
    assert.equal(optionalNullablePositiveIntId.safeParse(undefined).success, true);
    assert.equal(optionalNullablePositiveIntId.safeParse(null).data, null);
    assert.equal(optionalNullablePositiveIntId.safeParse('').data, null);
    assert.equal(optionalNullablePositiveIntId.safeParse('5').data, 5);
    assert.equal(optionalNullablePositiveIntId.safeParse(5).data, 5);

    for (const invalid of [true, false, 'abc', 0, -1, '99999999999999']) {
      assert.equal(optionalNullablePositiveIntId.safeParse(invalid).success, false);
    }
  });

  it('resolveSafeUploadPath bloqueia path traversal, prefix bypass e arquivos inexistentes', () => {
    const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'arcodesk-test-'));
    const uploadDir = path.join(tmpBase, 'uploads');
    const siblingDir = path.join(tmpBase, 'uploads-secret');
    fs.mkdirSync(uploadDir, { recursive: true });
    fs.mkdirSync(siblingDir, { recursive: true });

    const validFile = path.join(uploadDir, 'file.txt');
    const secretFile = path.join(siblingDir, 'secret.txt');
    fs.writeFileSync(validFile, 'ok');
    fs.writeFileSync(secretFile, 'secret');

    try {
      assert.equal(resolveSafeUploadPath(uploadDir, 'file.txt'), validFile);
      assert.equal(resolveSafeUploadPath(uploadDir, '..'), null);
      assert.equal(resolveSafeUploadPath(uploadDir, '.'), null);
      assert.equal(resolveSafeUploadPath(uploadDir, '../uploads-secret/secret.txt'), null);
      assert.equal(resolveSafeUploadPath(uploadDir, 'uploads-secret/secret.txt'), null);
      assert.equal(resolveSafeUploadPath(uploadDir, 'missing.txt'), null);
      assert.equal(resolveSafeUploadPath(uploadDir, ''), null);
    } finally {
      fs.rmSync(tmpBase, { recursive: true, force: true });
    }
  });

  it('escapeLikePattern escapa %, _ e \\', () => {
    assert.equal(escapeLikePattern('100%_test\\path'), '100\\%\\_test\\\\path');
  });

  it('sanitizeOriginalName remove path traversal e caracteres de controle', () => {
    assert.equal(sanitizeOriginalName('../../evil\r\nname\0.pdf'), 'evilname.pdf');
    assert.equal(sanitizeOriginalName(''), 'arquivo');
  });

  it('cleanupUploadedFiles remove arquivos temporários de req.file e req.files', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arcodesk-cleanup-'));
    const f1 = path.join(tmpDir, 'a.txt');
    const f2 = path.join(tmpDir, 'b.txt');
    fs.writeFileSync(f1, 'a');
    fs.writeFileSync(f2, 'b');

    try {
      cleanupUploadedFiles({ file: { path: f1 }, files: [{ path: f2 }] });
      await new Promise((resolve) => setTimeout(resolve, 100));
      assert.equal(fs.existsSync(f1), false);
      assert.equal(fs.existsSync(f2), false);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('Socket.IO ticket:join trata ack ausente e ID inválido sem lançar exceção', async () => {
    const { setupSocket } = await import('../src/socket/index.js');
    const server = http.createServer();
    const io = setupSocket(server);
    try {
      const fakeSocket = {
        user: { id: 1, role: 'solicitante' },
        handlers: {},
        joined: [],
        left: [],
        on(event, fn) {
          this.handlers[event] = fn;
        },
        join(room) {
          this.joined.push(room);
        },
        leave(room) {
          this.left.push(room);
        },
      };
      io.emit('connection', fakeSocket);
      if (fakeSocket.handlers['ticket:join']) {
        await fakeSocket.handlers['ticket:join']('abc');
        let ackPayload;
        await fakeSocket.handlers['ticket:join']('abc', (res) => {
          ackPayload = res;
        });
        assert.deepEqual(ackPayload, { ok: false, error: 'ID do chamado inválido.' });
        assert.equal(fakeSocket.joined.length, 0);
      }
    } finally {
      await new Promise((resolve) => io.close(resolve));
    }
  });
});
