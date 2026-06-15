import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { getEnv } from '../config/env';
import { QUEUE_NAME } from '../config/constants';

export function getBullConnection(): { host: string; port: number } {
  const env = getEnv();
  const [redisHost, redisPort] = env.REDIS_URL.replace('redis://', '').split(':');
  return { host: redisHost ?? 'localhost', port: parseInt(redisPort ?? '6379', 10) };
}

export function createTaskQueue(): Queue {
  return new Queue(QUEUE_NAME, {
    connection: getBullConnection(),
    defaultJobOptions: {
      removeOnComplete: { count: 100 },
      removeOnFail: { count: 200 },
    },
  });
}

export function createRedisClient(): IORedis {
  const env = getEnv();
  return new IORedis(env.REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    lazyConnect: true,
  });
}
