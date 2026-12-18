import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { corsOriginValidator } from './config/cors.js';
import { openApiSpec } from './docs/openapi.js';
import { apiLimiter } from './middlewares/rateLimiter.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';

import authRoutes from './modules/auth/auth.routes.js';
import ticketsRoutes from './modules/tickets/tickets.routes.js';
import messagesRoutes from './modules/messages/messages.routes.js';
import faqRoutes from './modules/faq/faq.routes.js';
import adminRoutes from './modules/admin/admin.routes.js';

export function createApp() {
  const app = express();

  if (env.trustProxy) {
    app.set('trust proxy', env.trustProxy);
  }

  app.use(
    helmet(
      env.isProd
        ? undefined
        : {
            contentSecurityPolicy: {
              directives: {
                upgradeInsecureRequests: null,
              },
            },
          }
    )
  );
  app.use(
    cors({
      origin: corsOriginValidator,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'arcodesk-backend', timestamp: new Date().toISOString() });
  });

  app.use(apiLimiter);

  app.get('/api/docs.json', (_req, res) => res.json(openApiSpec));
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

  app.use('/api/auth', authRoutes);
  app.use('/api/tickets', ticketsRoutes);
  app.use('/api/messages', messagesRoutes);
  app.use('/api/faq', faqRoutes);
  app.use('/api/admin', adminRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
