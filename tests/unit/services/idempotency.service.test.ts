import { describe, it, expect, vi, beforeEach } from 'vitest';
import { IdempotencyService } from '../../../src/services/idempotency.service';
import { IScheduleRepository } from '../../../src/repositories/schedule.repository';

function makeRepoMock() {
  return {
    create: vi.fn(),
    findById: vi.fn(),
    findAll: vi.fn(),
    update: vi.fn(),
    findByIdempotencyKey: vi.fn(),
    createRun: vi.fn(),
    updateRun: vi.fn(),
    createIdempotencyKey: vi.fn(),
  } as unknown as IScheduleRepository;
}

describe('IdempotencyService', () => {
  let repo: IScheduleRepository;
  let service: IdempotencyService;

  beforeEach(() => {
    repo = makeRepoMock();
    service = new IdempotencyService(repo);
  });

  it('findExisting returns null when no key in DB', async () => {
    vi.mocked(repo.findByIdempotencyKey).mockResolvedValue(null);
    const result = await service.findExisting('key-123');
    expect(result).toBeNull();
  });

  it('findExisting returns task when key exists', async () => {
    const task = { id: 'task-1', idempotencyKey: 'key-123' } as never;
    vi.mocked(repo.findByIdempotencyKey).mockResolvedValue(task);
    const result = await service.findExisting('key-123');
    expect(result?.id).toBe('task-1');
  });

  it('registerKey returns true on success', async () => {
    vi.mocked(repo.createIdempotencyKey).mockResolvedValue(true);
    const result = await service.registerKey('key-new', 'task-1');
    expect(result).toBe(true);
  });

  it('registerKey returns false when key already exists', async () => {
    vi.mocked(repo.createIdempotencyKey).mockResolvedValue(false);
    const result = await service.registerKey('key-dup', 'task-1');
    expect(result).toBe(false);
  });
});
