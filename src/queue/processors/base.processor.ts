import { Job } from 'bullmq';
import { TaskJobData, ProcessorResult } from '../../types/job.types';
import { withTimeout } from '../../utils/timeout.util';

export abstract class BaseProcessor {
  abstract execute(job: Job<TaskJobData>): Promise<ProcessorResult>;

  async run(job: Job<TaskJobData>): Promise<ProcessorResult> {
    const { timeoutMs } = job.data;
    return withTimeout(this.execute(job), timeoutMs);
  }
}
