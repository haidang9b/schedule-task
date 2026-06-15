import { IScheduleRepository } from '../repositories/schedule.repository';
import { TaskDoc } from '../types/task.types';

export class IdempotencyService {
  constructor(private readonly repo: IScheduleRepository) {}

  async findExisting(key: string): Promise<TaskDoc | null> {
    return this.repo.findByIdempotencyKey(key);
  }

  async registerKey(key: string, taskId: string): Promise<boolean> {
    return this.repo.createIdempotencyKey(key, taskId);
  }
}
