import { Request, Response, NextFunction } from 'express';
import { AppError } from './app-error';
import pino from 'pino';

const logger = pino({ level: process.env.LOG_LEVEL ?? 'info' });

// Express error handlers must have exactly 4 parameters
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: Error, req: Request, res: Response, _next: NextFunction): void {
  const correlationId = req.correlationId;

  if (err instanceof AppError) {
    logger.warn({ err, correlationId, code: err.code }, 'Application error');
    res.status(err.statusCode).json({
      error: { code: err.code, message: err.message, details: err.details },
      correlationId,
    });
    return;
  }

  // Unhandled errors — never expose stack traces to clients
  logger.error({ err, correlationId }, 'Unhandled error');
  res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' },
    correlationId,
  });
}
