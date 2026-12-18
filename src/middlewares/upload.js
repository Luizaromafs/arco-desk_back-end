import multer from 'multer';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { env } from '../config/env.js';
import { AppError } from '../errors/AppError.js';

if (!fs.existsSync(env.uploadDir)) {
  fs.mkdirSync(env.uploadDir, { recursive: true });
}

const MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
};

export function sanitizeOriginalName(name) {
  const cleaned = path.basename(String(name || 'arquivo')).replace(/[\r\n\0]/g, '').slice(0, 255);
  return cleaned || 'arquivo';
}

export function cleanupUploadedFiles(req) {
  const files = [];
  if (req?.file) {
    files.push(req.file);
  }
  if (Array.isArray(req?.files)) {
    files.push(...req.files);
  } else if (req?.files && typeof req.files === 'object') {
    for (const group of Object.values(req.files)) {
      if (Array.isArray(group)) {
        files.push(...group);
      }
    }
  }

  for (const file of files) {
    if (file?.path) {
      fs.promises.unlink(file.path).catch(() => {});
    }
  }
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, env.uploadDir),
  filename: (_req, file, cb) => {
    const ext = MIME_TO_EXT[file.mimetype] || '';
    cb(null, `${Date.now()}-${crypto.randomUUID()}${ext}`);
  },
});

export const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!Object.hasOwn(MIME_TO_EXT, file.mimetype)) {
      return cb(new AppError(`Tipo de arquivo não permitido: ${file.mimetype}`, 415));
    }
    return cb(null, true);
  },
});
