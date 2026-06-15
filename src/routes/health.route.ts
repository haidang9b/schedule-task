import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import IORedis from 'ioredis';

export function createHealthRouter(redis: IORedis): Router {
  const router = Router();

  router.get('/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', uptime: process.uptime(), timestamp: new Date().toISOString() });
  });

  router.get('/ready', async (_req: Request, res: Response) => {
    const checks: Record<string, string> = {};
    let healthy = true;

    try {
      await mongoose.connection.db?.admin().ping();
      checks.database = 'ok';
    } catch {
      checks.database = 'error';
      healthy = false;
    }

    try {
      await redis.ping();
      checks.redis = 'ok';
    } catch {
      checks.redis = 'error';
      healthy = false;
    }

    res.status(healthy ? 200 : 503).json({ status: healthy ? 'ready' : 'not_ready', checks });
  });

  return router;
}
