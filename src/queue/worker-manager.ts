import { Worker, QueueEvents, Job } from 'bullmq';
import { TaskJobData, ProcessorResult } from '../types/job.types';
import { TaskType, TaskStatus } from '../types/task.types';
import { BaseProcessor } from './processors/base.processor';
import { FileReadProcessor } from './processors/file-read.processor';
import { FileImportProcessor } from './processors/file-import.processor';
import { FormFillProcessor } from './processors/form-fill.processor';
import { EmailProcessor } from './processors/email.processor';
import { QUEUE_NAME, WORKER_CONCURRENCY, WORKER_LOCK_DURATION } from '../config/constants';
import { getEnv } from '../config/env';
import { TaskModel } from '../models/task.model';
import { TaskRunModel } from '../models/task-run.model';

const processorMap: Record<TaskType, BaseProcessor> = {
  [TaskType.FILE_READ]: new FileReadProcessor(),
  [TaskType.FILE_IMPORT]: new FileImportProcessor(),
  [TaskType.FORM_FILL]: new FormFillProcessor(),
  [TaskType.EMAIL]: new EmailProcessor(),
};

function getBullConnection() {
  const env = getEnv();
  const [redisHost, redisPort] = env.REDIS_URL.replace('redis://', '').split(':');
  return { host: redisHost ?? 'localhost', port: parseInt(redisPort ?? '6379', 10) };
}

export function startWorkers(): { worker: Worker; events: QueueEvents } {
  const connection = getBullConnection();

  const worker = new Worker<TaskJobData, ProcessorResult>(
    QUEUE_NAME,
    async (job: Job<TaskJobData>) => {
      const { taskId, type, correlationId } = job.data;

      const run = await TaskRunModel.create({
        taskId,
        status: TaskStatus.RUNNING,
        attempt: (job.attemptsMade ?? 0) + 1,
        correlationId,
        startedAt: new Date(),
      });

      const newStatus = (job.attemptsMade ?? 0) > 0 ? TaskStatus.RETRYING : TaskStatus.RUNNING;
      await TaskModel.findByIdAndUpdate(taskId, {
        $set: { status: newStatus, lastRunAt: new Date(), retryCount: job.attemptsMade ?? 0 },
      });

      const processor = processorMap[type as TaskType];
      const startTime = Date.now();
      let result: ProcessorResult;

      try {
        result = await processor.run(job);
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : String(err);
        const errorStack = err instanceof Error ? err.stack : undefined;
        const durationMs = Date.now() - startTime;

        await TaskRunModel.findByIdAndUpdate(run._id, {
          $set: { status: TaskStatus.FAILED, finishedAt: new Date(), durationMs, errorMessage, errorStack },
        });

        throw err; // let BullMQ handle retry
      }

      const durationMs = Date.now() - startTime;

      await TaskRunModel.findByIdAndUpdate(run._id, {
        $set: { status: TaskStatus.SUCCESS, finishedAt: new Date(), durationMs, result: result.data as never },
      });

      await TaskModel.findByIdAndUpdate(taskId, { $set: { status: TaskStatus.SUCCESS } });

      return result;
    },
    {
      connection,
      concurrency: WORKER_CONCURRENCY,
      lockDuration: WORKER_LOCK_DURATION,
    },
  );

  const events = new QueueEvents(QUEUE_NAME, { connection });

  worker.on('error', (err) => {
    console.error('[worker] Error:', err);
  });

  return { worker, events };
}
