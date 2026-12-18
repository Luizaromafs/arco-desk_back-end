import { Server } from 'socket.io';
import { corsOriginValidator } from '../config/cors.js';
import { verifyTokenAndLoadUser } from '../middlewares/auth.js';
import { positiveIntId } from '../utils/schemas.js';
import { assertTicketAccess } from '../modules/tickets/tickets.service.js';

export function setupSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: corsOriginValidator, credentials: true },
  });

  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Token obrigatório.'));
    try {
      socket.user = await verifyTokenAndLoadUser(token);
      return next();
    } catch (err) {
      return next(new Error(err?.isOperational ? err.message : 'Token inválido.'));
    }
  });

  io.on('connection', (socket) => {
    socket.on('ticket:join', async (ticketId, ack) => {
      const safeAck = typeof ack === 'function' ? ack : () => {};
      const parsed = positiveIntId.safeParse(ticketId);
      if (!parsed.success) {
        return safeAck({ ok: false, error: 'ID do chamado inválido.' });
      }
      try {
        await assertTicketAccess(parsed.data, socket.user);
        socket.join(`ticket:${parsed.data}`);
        return safeAck({ ok: true });
      } catch (err) {
        return safeAck({
          ok: false,
          error: err?.isOperational ? err.message : 'Erro interno ao entrar na sala.',
        });
      }
    });

    socket.on('ticket:leave', (ticketId) => {
      const parsed = positiveIntId.safeParse(ticketId);
      if (parsed.success) {
        socket.leave(`ticket:${parsed.data}`);
      }
    });
  });

  return io;
}
