import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ScheduleService } from '../../../src/services/schedule.service';
import { TaskType, TaskStatus } from '../../../src/types/task.types';
import { AppError } from '../../../src/errors/app-error';

function makeTask(overrides = {}) {
  return {
    id: 'task-1',
    name: 'test',
    type: TaskType.FILE_READ,
    payload: { filePath: '/tmp/allowed/test.txt' },
    status: TaskStatus.PENDING,
    scheduleAt: new Date(Date.now() + 60000),
    cronExpr: null,
    idempotencyKey: null,
    maxRetries: 3,
    retryDelay: 5000,
    timeoutMs: 30000,
    retryCount: 0,
    bullJobId: null,
    lastRunAt: null,
    nextRunAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    cancelledAt: null,
    pausedAt: null,
    runs: [],
    ...overrides,
  };
}

function makeRepoMock() {
  const task = makeTask();
  return {
    create: vi.fn().mockResolvedValue(task),
    findById: vi.fn().mockResolvedValue(task),
    findAll: vi.fn().mockResolvedValue({ tasks: [task], total: 1 }),
    update: vi.fn().mockResolvedValue(task),
    findByIdempotencyKey: vi.fn().mockResolvedValue(null),
    createRun: vi.fn(),
    updateRun: vi.fn(),
    createIdempotencyKey: vi.fn().mockResolvedValue(true),
  };
}

function makeQueueMock() {
  return {
    add: vi.fn().mockResolvedValue({ id: 'job-1' }),
    getJob: vi.fn().mockResolvedValue(null),
    removeRepeatable: vi.fn().mockResolvedValue(undefined),
  };
}

describe('ScheduleService', () => {
  let repo: ReturnType<typeof makeRepoMock>;
  let queue: ReturnType<typeof makeQueueMock>;
  let service: ScheduleService;

  beforeEach(() => {
    repo = makeRepoMock();
    queue = makeQueueMock();
    service = new ScheduleService(queue as never, repo as never);
  });

  describe('createTask', () => {
    it('creates a FILE_READ task with scheduleAt', async () => {
      const dto = {
        name: 'Read config',
        type: TaskType.FILE_READ,
        payload: { filePath: '/tmp/test.txt' },
        scheduleAt: new Date(Date.now() + 10000).toISOString(),
      };
      const { task, created } = await service.createTask(dto, 'corr-1');
      expect(created).toBe(true);
      expect(repo.create).toHaveBeenCalledOnce();
      expect(queue.add).toHaveBeenCalledOnce();
      expect(task.id).toBe('task-1');
    });

    it('creates a recurring task with cronExpr', async () => {
      const cronTask = makeTask({ id: 'task-cron', scheduleAt: null, cronExpr: '* * * * *' });
      repo.create.mockResolvedValue(cronTask);
      repo.update.mockResolvedValue(cronTask);

      const dto = {
        name: 'Recurring read',
        type: TaskType.FILE_READ,
        payload: { filePath: '/tmp/test.txt' },
        cronExpr: '* * * * *',
      };
      const { created } = await service.createTask(dto, 'corr-2');
      expect(created).toBe(true);
      expect(queue.add).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ type: TaskType.FILE_READ }),
        expect.objectContaining({ repeat: { pattern: '* * * * *' } }),
      );
    });

    it('throws INVALID_SCHEDULE when neither scheduleAt nor cronExpr provided', async () => {
      const dto = {
        name: 'Bad task',
        type: TaskType.FILE_READ,
        payload: { filePath: '/tmp/test.txt' },
      };
      await expect(service.createTask(dto, 'corr-3')).rejects.toThrow(AppError);
    });

    it('throws INVALID_PAYLOAD for bad payload', async () => {
      const dto = {
        name: 'Bad payload',
        type: TaskType.FILE_READ,
        payload: {},
        scheduleAt: new Date(Date.now() + 10000).toISOString(),
      };
      await expect(service.createTask(dto, 'corr-4')).rejects.toThrow(AppError);
    });
  });

  describe('cancelTask', () => {
    it('cancels a PENDING task', async () => {
      repo.findById.mockResolvedValue(makeTask({ bullJobId: 'job-1', cronExpr: null }));
      repo.update.mockResolvedValue(makeTask({ status: TaskStatus.CANCELLED }));

      const result = await service.cancelTask('task-1');
      expect(result.status).toBe(TaskStatus.CANCELLED);
    });

    it('throws TASK_NOT_FOUND when task does not exist', async () => {
      repo.findById.mockResolvedValue(null);
      await expect(service.cancelTask('nonexistent')).rejects.toThrow(AppError);
    });

    it('throws TASK_NOT_CANCELLABLE for SUCCESS tasks', async () => {
      repo.findById.mockResolvedValue(makeTask({ status: TaskStatus.SUCCESS }));
      await expect(service.cancelTask('task-1')).rejects.toThrow(AppError);
    });
  });

  describe('getTask', () => {
    it('returns task with runs', async () => {
      const result = await service.getTask('task-1');
      expect(result.id).toBe('task-1');
    });

    it('throws TASK_NOT_FOUND when not found', async () => {
      repo.findById.mockResolvedValue(null);
      await expect(service.getTask('missing')).rejects.toThrow(AppError);
    });
  });
});
