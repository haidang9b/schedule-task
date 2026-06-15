import { Queue } from 'bullmq';
import { randomUUID } from 'crypto';
import { ScheduleRepository, IScheduleRepository, FindAllOptions } from '../repositories/schedule.repository';
import { IdempotencyService } from './idempotency.service';
import { validatePayload } from '../validators/payload.validator';
import { isValidCronExpression } from '../utils/cron.util';
import { AppError } from '../errors/app-error';
import { ErrorCodes } from '../errors/error-codes';
import { CreateTaskDto, PushTaskDto, TaskType, TaskStatus, TaskDoc } from '../types/task.types';
import { TaskJobData } from '../types/job.types';
import { JOB_NAME, DEFAULT_MAX_RETRIES, DEFAULT_RETRY_DELAY_MS, DEFAULT_TIMEOUT_MS } from '../config/constants';

export class ScheduleService {
  private readonly repo: IScheduleRepository;
  private readonly idempotency: IdempotencyService;

  constructor(
    private readonly queue: Queue,
    repo: IScheduleRepository = new ScheduleRepository(),
  ) {
    this.repo = repo;
    this.idempotency = new IdempotencyService(repo);
  }

  async createTask(dto: CreateTaskDto, correlationId: string): Promise<{ task: TaskDoc; created: boolean }> {
    this.validateScheduleFields(dto);
    validatePayload(dto.type as TaskType, dto.payload);

    const task = await this.repo.create({
      name: dto.name,
      type: dto.type,
      payload: dto.payload,
      scheduleAt: dto.scheduleAt ? new Date(dto.scheduleAt) : undefined,
      cronExpr: dto.cronExpr,
      maxRetries: dto.maxRetries ?? DEFAULT_MAX_RETRIES,
      retryDelay: dto.retryDelay ?? DEFAULT_RETRY_DELAY_MS,
      timeoutMs: dto.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    });

    await this.enqueue(task, correlationId);
    return { task, created: true };
  }

  async pushTask(dto: PushTaskDto, correlationId: string): Promise<{ task: TaskDoc; created: boolean }> {
    if (!dto.idempotencyKey) {
      throw new AppError(ErrorCodes.MISSING_IDEMPOTENCY_KEY, 400, undefined, 'idempotencyKey is required for push');
    }

    const existing = await this.idempotency.findExisting(dto.idempotencyKey);
    if (existing) {
      return { task: existing, created: false };
    }

    this.validateScheduleFields(dto);
    validatePayload(dto.type as TaskType, dto.payload);

    const task = await this.repo.create({
      name: dto.name,
      type: dto.type,
      payload: dto.payload,
      scheduleAt: dto.scheduleAt ? new Date(dto.scheduleAt) : undefined,
      cronExpr: dto.cronExpr,
      idempotencyKey: dto.idempotencyKey,
      maxRetries: dto.maxRetries ?? DEFAULT_MAX_RETRIES,
      retryDelay: dto.retryDelay ?? DEFAULT_RETRY_DELAY_MS,
      timeoutMs: dto.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    });

    const registered = await this.idempotency.registerKey(dto.idempotencyKey, task.id);
    if (!registered) {
      // Race condition — another request beat us
      const winner = await this.idempotency.findExisting(dto.idempotencyKey);
      if (winner) return { task: winner, created: false };
    }

    await this.enqueue(task, correlationId);
    return { task, created: true };
  }

  async listTasks(options: FindAllOptions): Promise<{ tasks: TaskDoc[]; total: number; page: number; limit: number }> {
    const page = options.page ?? 1;
    const limit = options.limit ?? 20;
    const { tasks, total } = await this.repo.findAll({ ...options, page, limit });
    return { tasks, total, page, limit };
  }

  async getTask(id: string): Promise<TaskDoc & { runs: unknown[] }> {
    const task = await this.repo.findById(id);
    if (!task) throw new AppError(ErrorCodes.TASK_NOT_FOUND, 404, undefined, `Task ${id} not found`);
    return task;
  }

  async cancelTask(id: string): Promise<TaskDoc> {
    const task = await this.repo.findById(id);
    if (!task) throw new AppError(ErrorCodes.TASK_NOT_FOUND, 404, undefined, `Task ${id} not found`);

    const terminal = [TaskStatus.SUCCESS, TaskStatus.FAILED, TaskStatus.CANCELLED];
    if (terminal.includes(task.status)) {
      throw new AppError(
        ErrorCodes.TASK_NOT_CANCELLABLE,
        400,
        { currentStatus: task.status },
        `Task in status ${task.status} cannot be cancelled`,
      );
    }

    if (task.bullJobId) {
      try {
        const job = await this.queue.getJob(task.bullJobId);
        if (job) await job.remove();
      } catch {
        // Job may already be gone
      }

      if (task.cronExpr) {
        try {
          await this.queue.removeRepeatable(JOB_NAME, { pattern: task.cronExpr, jobId: task.id });
        } catch {
          // Ignore if not present
        }
      }
    }

    return this.repo.update(id, { status: TaskStatus.CANCELLED, cancelledAt: new Date() });
  }

  async pauseTask(id: string): Promise<TaskDoc> {
    const task = await this.repo.findById(id);
    if (!task) throw new AppError(ErrorCodes.TASK_NOT_FOUND, 404, undefined, `Task ${id} not found`);

    if (task.status !== TaskStatus.PENDING) {
      throw new AppError(
        ErrorCodes.TASK_NOT_CANCELLABLE,
        400,
        { currentStatus: task.status },
        `Only PENDING tasks can be paused`,
      );
    }

    if (task.bullJobId) {
      try {
        const job = await this.queue.getJob(task.bullJobId);
        if (job) await job.remove();
      } catch {
        // Ignore
      }
    }

    return this.repo.update(id, { status: TaskStatus.PAUSED, pausedAt: new Date() });
  }

  private validateScheduleFields(dto: CreateTaskDto): void {
    if (!dto.scheduleAt && !dto.cronExpr) {
      throw new AppError(ErrorCodes.INVALID_SCHEDULE, 400, undefined, 'Either scheduleAt or cronExpr must be provided');
    }
    if (dto.scheduleAt && dto.cronExpr) {
      throw new AppError(
        ErrorCodes.INVALID_SCHEDULE,
        400,
        undefined,
        'Provide either scheduleAt or cronExpr, not both',
      );
    }
    if (dto.cronExpr && !isValidCronExpression(dto.cronExpr)) {
      throw new AppError(
        ErrorCodes.INVALID_CRON_EXPRESSION,
        400,
        { cronExpr: dto.cronExpr },
        'Invalid cron expression',
      );
    }
    if (dto.scheduleAt) {
      const date = new Date(dto.scheduleAt);
      if (isNaN(date.getTime())) {
        throw new AppError(ErrorCodes.INVALID_SCHEDULE, 400, undefined, 'scheduleAt must be a valid ISO date string');
      }
    }
  }

  private async enqueue(task: TaskDoc, correlationId: string): Promise<void> {
    const jobData: TaskJobData = {
      taskId: task.id,
      type: task.type as TaskType,
      payload: task.payload,
      correlationId: correlationId ?? randomUUID(),
      timeoutMs: task.timeoutMs,
      attempt: 0,
    };

    const delay = task.scheduleAt ? Math.max(0, task.scheduleAt.getTime() - Date.now()) : 0;
    const jobOptions = task.cronExpr
      ? {
          jobId: task.id,
          repeat: { pattern: task.cronExpr },
          attempts: task.maxRetries + 1,
          backoff: { type: 'exponential' as const, delay: task.retryDelay },
        }
      : {
          jobId: task.id,
          delay,
          attempts: task.maxRetries + 1,
          backoff: { type: 'exponential' as const, delay: task.retryDelay },
        };

    const job = await this.queue.add(JOB_NAME, jobData, jobOptions);
    await this.repo.update(task.id, { bullJobId: job.id ?? task.id });
  }
}
