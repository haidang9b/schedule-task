import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { TaskType, TaskStatus } from '../../../src/types/task.types';
import { buildTestApp } from '../../helpers/test-app';

function makeTask(status: TaskStatus) {
  return {
    id: 'task-1',
    name: 'Test',
    type: TaskType.FILE_READ,
    payload: { filePath: '/tmp/test.txt' },
    status,
    scheduleAt: new Date(Date.now() + 60000),
    cronExpr: null,
    idempotencyKey: null,
    maxRetries: 3,
    retryCount: 0,
    retryDelay: 5000,
    timeoutMs: 30000,
    bullJobId: 'job-1',
    lastRunAt: null,
    nextRunAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    cancelledAt: null,
    pausedAt: null,
    runs: [],
  };
}

describe('PATCH /api/schedules/:id/cancel', () => {
  it('cancels a PENDING task', async () => {
    const cancelledTask = { ...makeTask(TaskStatus.PENDING), status: TaskStatus.CANCELLED };
    const app = buildTestApp({
      findById: vi.fn().mockResolvedValue(makeTask(TaskStatus.PENDING)),
      update: vi.fn().mockResolvedValue(cancelledTask),
    });

    const res = await request(app)
      .patch('/api/schedules/task-1/cancel')
      .send({ action: 'cancel' });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe(TaskStatus.CANCELLED);
  });

  it('returns 400 when trying to cancel a SUCCESS task', async () => {
    const app = buildTestApp({
      findById: vi.fn().mockResolvedValue(makeTask(TaskStatus.SUCCESS)),
      update: vi.fn(),
    });

    const res = await request(app)
      .patch('/api/schedules/task-1/cancel')
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('TASK_NOT_CANCELLABLE');
  });

  it('returns 404 for an unknown task', async () => {
    const app = buildTestApp({
      findById: vi.fn().mockResolvedValue(null),
      update: vi.fn(),
    });

    const res = await request(app)
      .patch('/api/schedules/nonexistent/cancel')
      .send({});

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('TASK_NOT_FOUND');
  });
});
