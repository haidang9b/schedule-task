import { Application } from 'express';
import { vi } from 'vitest';
import { buildApp } from '../../src/app';
import { IScheduleRepository } from '../../src/repositories/schedule.repository';

function createMockRepo(overrides: Record<string, unknown> = {}): IScheduleRepository {
  return {
    create: vi.fn(),
    findById: vi.fn(),
    findAll: vi.fn().mockResolvedValue({ tasks: [], total: 0 }),
    update: vi.fn(),
    findByIdempotencyKey: vi.fn().mockResolvedValue(null),
    createRun: vi.fn(),
    updateRun: vi.fn(),
    createIdempotencyKey: vi.fn().mockResolvedValue(true),
    ...overrides,
  } as unknown as IScheduleRepository;
}

function createMockQueue() {
  return {
    add: vi.fn().mockResolvedValue({ id: 'mock-job-id' }),
    getJob: vi.fn().mockResolvedValue(null),
    close: vi.fn().mockResolvedValue(undefined),
    removeRepeatable: vi.fn().mockResolvedValue(undefined),
  };
}

function createMockRedis() {
  return {
    ping: vi.fn().mockResolvedValue('PONG'),
    disconnect: vi.fn(),
  };
}

export function buildTestApp(
  repoOverrides: Record<string, unknown> = {},
  queueOverrides: Record<string, unknown> = {},
): Application {
  const repo = createMockRepo(repoOverrides);
  const queue = { ...createMockQueue(), ...queueOverrides };
  const redis = createMockRedis();
  return buildApp(queue as never, redis as never, repo);
}
