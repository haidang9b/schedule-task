import 'express-async-errors';
import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import swaggerUi from 'swagger-ui-express';
import { Queue } from 'bullmq';
import IORedis from 'ioredis';

import { correlationMiddleware } from './middleware/correlation.middleware';
import { notFoundHandler } from './middleware/not-found.middleware';
import { errorHandler } from './errors/error-handler';
import { createHealthRouter } from './routes/health.route';
import { createScheduleRouter } from './routes/schedules/index.route';
import { openApiSpec } from './docs/openapi';
import { IScheduleRepository } from './repositories/schedule.repository';

export function buildApp(taskQueue: Queue, redis: IORedis, repo?: IScheduleRepository): Application {
  const app = express();

  // Helmet — disable CSP on /docs so swagger-ui inline scripts/styles are allowed
  app.use((req, res, next) => {
    if (req.path.startsWith('/docs') || req.path === '/api-docs.json') {
      return next();
    }
    helmet()(req, res, next);
  });

  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));

  // Request logging (skip in test)
  if (process.env.NODE_ENV !== 'test') {
    app.use(morgan('combined'));
  }

  // Correlation ID on every request
  app.use(correlationMiddleware);

  // Swagger UI at /docs
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec, {
    customSiteTitle: 'Schedule Task API',
    swaggerOptions: {
      persistAuthorization: true,
      displayRequestDuration: true,
      docExpansion: 'list',
      filter: true,
      tryItOutEnabled: true,
    },
  }));

  // Raw OpenAPI JSON — importable into Postman / Bruno
  app.get('/api-docs.json', (_req: Request, res: Response) => {
    res.json(openApiSpec);
  });

  // Routes
  app.use('/', createHealthRouter(redis));
  app.use('/api/schedules', createScheduleRouter(taskQueue, repo));

  // 404 + error handlers (must be last)
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
