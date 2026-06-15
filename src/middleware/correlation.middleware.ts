import { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'crypto';

export function correlationMiddleware(req: Request, res: Response, next: NextFunction): void {
  const fromHeader = req.headers['x-correlation-id'];
  req.correlationId =
    typeof fromHeader === 'string' && fromHeader.length > 0 ? fromHeader : randomUUID();
  res.setHeader('x-correlation-id', req.correlationId);
  next();
}
