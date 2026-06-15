import 'dotenv/config';
import { buildApp } from './app';
import { getEnv } from './config/env';
import { connectMongoose, disconnectMongoose } from './plugins/mongoose';
import { createTaskQueue, createRedisClient } from './plugins/bullmq';
import { startWorkers } from './queue/worker-manager';

async function main() {
  const env = getEnv();

  await connectMongoose();

  const redis = createRedisClient();
  await redis.connect();

  const taskQueue = createTaskQueue();

  const app = buildApp(taskQueue, redis);

  const { worker, events } = startWorkers();

  const server = app.listen(env.PORT, env.HOST, () => {
    console.log(`Server running on http://${env.HOST}:${env.PORT}`);
    console.log(`Swagger UI: http://${env.HOST}:${env.PORT}/docs`);
  });

  async function shutdown() {
    console.log('Shutting down...');
    server.close();
    await worker.close();
    await events.close();
    await taskQueue.close();
    redis.disconnect();
    await disconnectMongoose();
    process.exit(0);
  }

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
