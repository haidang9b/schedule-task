import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { TaskType, TaskStatus } from '../../../src/types/task.types';
import { buildTestApp } from '../../helpers/test-app';

function makeTask(overrides = {}) {
  return {
    id: 'task-1',
    name: 'Test Task',
    type: TaskType.FILE_READ,
    payload: { filePath: '/tmp/test.txt' },
    status: TaskStatus.PENDING,
    scheduleAt: new Date(Date.now() + 60000),
    cronExpr: null,
    idempotencyKey: null,
    maxRetries: 3,
    retryCount: 0,
    retryDelay: 5000,
    timeoutMs: 30000,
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

describe('POST /api/schedules', () => {
  it('returns 201 for valid FILE_READ task', async () => {
    const task = makeTask();
    const app = buildTestApp({
      create: vi.fn().mockResolvedValue(task),
      update: vi.fn().mockResolvedValue(task),
    });

    const res = await request(app)
      .post('/api/schedules')
      .send({
        name: 'Read config',
        type: TaskType.FILE_READ,
        payload: { filePath: '/tmp/test.txt' },
        scheduleAt: new Date(Date.now() + 60000).toISOString(),
      });

    expect(res.status).toBe(201);
    expect(res.body.data.id).toBe('task-1');
    expect(res.body.data.status).toBe(TaskStatus.PENDING);
  });

  it('returns 400 for invalid payload (missing filePath)', async () => {
    const app = buildTestApp();

    const res = await request(app)
      .post('/api/schedules')
      .send({
        name: 'Bad task',
        type: TaskType.FILE_READ,
        payload: {},
        scheduleAt: new Date(Date.now() + 60000).toISOString(),
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_PAYLOAD');
  });

  it('returns 400 when neither scheduleAt nor cronExpr is provided', async () => {
    const app = buildTestApp();

    const res = await request(app)
      .post('/api/schedules')
      .send({
        name: 'No schedule',
        type: TaskType.FILE_READ,
        payload: { filePath: '/tmp/test.txt' },
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_SCHEDULE');
  });

  it('returns 400 for invalid task type', async () => {
    const app = buildTestApp();

    const res = await request(app)
      .post('/api/schedules')
      .send({
        name: 'Bad type',
        type: 'INVALID_TYPE',
        payload: { filePath: '/tmp/test.txt' },
        scheduleAt: new Date(Date.now() + 60000).toISOString(),
      });

    expect(res.status).toBe(400);
  });
});
