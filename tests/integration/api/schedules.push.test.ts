import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { TaskType, TaskStatus } from '../../../src/types/task.types';
import { buildTestApp } from '../../helpers/test-app';

const baseTask = {
  id: 'task-existing',
  name: 'Existing',
  type: TaskType.EMAIL,
  payload: { to: ['a@b.com'], subject: 'Hi', body: 'Hello' },
  status: TaskStatus.PENDING,
  scheduleAt: new Date(Date.now() + 60000),
  cronExpr: null,
  idempotencyKey: 'key-abc',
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
};

const pushBody = {
  name: 'Push email',
  type: TaskType.EMAIL,
  payload: { to: ['a@b.com'], subject: 'Hi', body: 'Hello' },
  scheduleAt: new Date(Date.now() + 60000).toISOString(),
  idempotencyKey: 'key-abc',
};

describe('POST /api/schedules/push — idempotency', () => {
  it('returns 201 on first push', async () => {
    const newTask = { ...baseTask, id: 'task-new' };
    const app = buildTestApp({
      findByIdempotencyKey: vi.fn().mockResolvedValue(null), // key not found yet
      create: vi.fn().mockResolvedValue(newTask),
      update: vi.fn().mockResolvedValue(newTask),
      createIdempotencyKey: vi.fn().mockResolvedValue(true),
    });

    const res = await request(app).post('/api/schedules/push').send(pushBody);

    expect(res.status).toBe(201);
    expect(res.body.data.id).toBe('task-new');
  });

  it('returns 200 on duplicate push with same idempotencyKey', async () => {
    const app = buildTestApp({
      findByIdempotencyKey: vi.fn().mockResolvedValue(baseTask), // key already exists
    });

    const res = await request(app).post('/api/schedules/push').send(pushBody);

    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe('task-existing');
  });

  it('returns 400 when idempotencyKey is missing', async () => {
    const app = buildTestApp();

    const res = await request(app)
      .post('/api/schedules/push')
      .send({
        name: 'Missing key',
        type: TaskType.EMAIL,
        payload: { to: ['a@b.com'], subject: 'Hi', body: 'Hello' },
        scheduleAt: new Date(Date.now() + 60000).toISOString(),
        // no idempotencyKey
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('MISSING_IDEMPOTENCY_KEY');
  });
});
