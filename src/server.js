import http from 'http';
import { env } from './config/env.js';
import { initDatabase, pool } from './config/database.js';
import { setupSocket } from './socket/index.js';
import { createApp } from './app.js';

const app = createApp();
const server = http.createServer(app);
const io = setupSocket(server);
app.set('io', io);

async function bootstrap() {
  await initDatabase();
  server.listen(env.port, () => {
    console.log(`ArcoDesk API rodando em http://localhost:${env.port}`);
  });
}

let isShuttingDown = false;

function shutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.log(`\nRecebido ${signal}. Encerrando servidor com segurança...`);
  const forceExit = setTimeout(() => {
    console.error('Timeout no encerramento gracioso. Forçando saída.');
    process.exit(1);
  }, 10_000);
  forceExit.unref();

  io.close(async () => {
    await pool.end().catch(() => {});
    clearTimeout(forceExit);
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Rejection:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
  shutdown('uncaughtException');
});

bootstrap().catch((err) => {
  console.error('Falha ao iniciar o back-end:', err);
  process.exit(1);
});
