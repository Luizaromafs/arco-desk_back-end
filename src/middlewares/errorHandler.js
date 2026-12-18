import { ZodError } from 'zod';
import multer from 'multer';
import { env } from '../config/env.js';
import { cleanupUploadedFiles } from './upload.js';

export function notFoundHandler(req, res) {
  res.status(404).json({ error: `Rota não encontrada: ${req.method} ${req.originalUrl}` });
}

export function errorHandler(err, req, res, next) {
  cleanupUploadedFiles(req);

  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'Dados de entrada inválidos.',
      details: err.flatten().fieldErrors,
    });
  }

  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'JSON inválido no corpo da requisição.' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Payload excede o tamanho máximo permitido.' });
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'Arquivo excede o limite máximo permitido (10 MB).' });
    }
    if (err.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({ error: 'Número máximo de arquivos excedido.' });
    }
    if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({ error: 'Campo de arquivo inesperado no upload.' });
    }
    return res.status(400).json({ error: `Erro no upload: ${err.message}` });
  }

  if (err.code === '23505') {
    return res.status(409).json({ error: 'Registro duplicado.' });
  }
  if (err.code === '23503') {
    return res.status(400).json({ error: 'Referência inválida (registro relacionado inexistente).' });
  }
  if (err.code === '22P02') {
    return res.status(400).json({ error: 'Formato de identificador inválido.' });
  }
  if (err.code === '22003') {
    return res.status(400).json({ error: 'Valor numérico fora do intervalo permitido.' });
  }
  if (err.code === '22001') {
    return res.status(400).json({ error: 'Texto excede o tamanho máximo permitido.' });
  }
  if (err.code === '23502') {
    return res.status(400).json({ error: 'Campo obrigatório não informado.' });
  }
  if (err.code === '23514') {
    return res.status(400).json({ error: 'Valor viola restrição de integridade.' });
  }

  const status = err.statusCode || 500;
  const payload = {
    error: err.isOperational ? err.message : 'Erro interno do servidor.',
  };

  if (err.details) payload.details = err.details;
  if (!err.isOperational) {
    console.error(err);
    if (!env.isProd) {
      payload.stack = err.stack;
    }
  }

  return res.status(status).json(payload);
}
