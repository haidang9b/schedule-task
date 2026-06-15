import { TaskModel } from '../models/task.model';
import { TaskRunModel } from '../models/task-run.model';
import { TaskDoc, TaskRunDoc, TaskStatus } from '../types/task.types';

export interface FindAllOptions {
  status?: TaskStatus;
  page?: number;
  limit?: number;
}

export interface CreateTaskData {
  name: string;
  type: string;
  payload: Record<string, unknown>;
  scheduleAt?: Date;
  cronExpr?: string;
  idempotencyKey?: string;
  maxRetries?: number;
  retryDelay?: number;
  timeoutMs?: number;
  bullJobId?: string;
}

export interface CreateTaskRunData {
  taskId: string;
  status: TaskStatus;
  attempt: number;
  correlationId: string;
  startedAt: Date;
  result?: Record<string, unknown>;
  errorMessage?: string;
  errorStack?: string;
  finishedAt?: Date;
  durationMs?: number;
}

export interface IScheduleRepository {
  create(data: CreateTaskData): Promise<TaskDoc>;
  findById(id: string): Promise<(TaskDoc & { runs: TaskRunDoc[] }) | null>;
  findAll(options?: FindAllOptions): Promise<{ tasks: TaskDoc[]; total: number }>;
  update(id: string, data: Partial<Omit<TaskDoc, 'id'>>): Promise<TaskDoc>;
  findByIdempotencyKey(key: string): Promise<TaskDoc | null>;
  createRun(data: CreateTaskRunData): Promise<TaskRunDoc>;
  updateRun(id: string, data: Partial<Omit<TaskRunDoc, 'id'>>): Promise<TaskRunDoc>;
  createIdempotencyKey(key: string, taskId: string): Promise<boolean>;
}

export class ScheduleRepository implements IScheduleRepository {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private toTaskDoc(raw: any): TaskDoc {
    const { _id, ...rest } = raw;
    return {
      id: String(_id),
      name: rest.name,
      type: rest.type,
      payload: rest.payload,
      status: rest.status,
      scheduleAt: rest.scheduleAt ?? null,
      cronExpr: rest.cronExpr ?? null,
      idempotencyKey: rest.idempotencyKey ?? null,
      maxRetries: rest.maxRetries,
      retryCount: rest.retryCount,
      retryDelay: rest.retryDelay,
      timeoutMs: rest.timeoutMs,
      lastRunAt: rest.lastRunAt ?? null,
      nextRunAt: rest.nextRunAt ?? null,
      bullJobId: rest.bullJobId ?? null,
      createdAt: rest.createdAt,
      updatedAt: rest.updatedAt,
      cancelledAt: rest.cancelledAt ?? null,
      pausedAt: rest.pausedAt ?? null,
    };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private toRunDoc(raw: any): TaskRunDoc {
    const { _id, ...rest } = raw;
    return {
      id: String(_id),
      taskId: String(rest.taskId),
      status: rest.status,
      attempt: rest.attempt,
      correlationId: rest.correlationId,
      startedAt: rest.startedAt,
      finishedAt: rest.finishedAt ?? null,
      durationMs: rest.durationMs ?? null,
      result: rest.result ?? null,
      errorMessage: rest.errorMessage ?? null,
      errorStack: rest.errorStack ?? null,
      createdAt: rest.createdAt,
      updatedAt: rest.updatedAt,
    };
  }

  async create(data: CreateTaskData): Promise<TaskDoc> {
    // Omit idempotencyKey entirely when not provided so the sparse unique
    // index only applies to documents that actually carry the field.
    const payload: Record<string, unknown> = { ...data };
    if (!payload['idempotencyKey']) delete payload['idempotencyKey'];
    const doc = await TaskModel.create(payload);
    return this.toTaskDoc(doc.toObject());
  }

  async findById(id: string): Promise<(TaskDoc & { runs: TaskRunDoc[] }) | null> {
    const doc = await TaskModel.findById(id).lean();
    if (!doc) return null;

    const runs = await TaskRunModel.find({ taskId: id }).sort({ startedAt: -1 }).lean();
    return {
      ...this.toTaskDoc(doc),
      runs: runs.map((r) => this.toRunDoc(r)),
    };
  }

  async findAll(options: FindAllOptions = {}): Promise<{ tasks: TaskDoc[]; total: number }> {
    const { status, page = 1, limit = 20 } = options;
    const filter = status ? { status } : {};
    const skip = (page - 1) * limit;

    const [docs, total] = await Promise.all([
      TaskModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      TaskModel.countDocuments(filter),
    ]);

    return { tasks: docs.map((d) => this.toTaskDoc(d)), total };
  }

  async update(id: string, data: Partial<Omit<TaskDoc, 'id'>>): Promise<TaskDoc> {
    const doc = await TaskModel.findByIdAndUpdate(id, { $set: data }, { new: true }).lean();
    if (!doc) throw new Error(`Task ${id} not found`);
    return this.toTaskDoc(doc);
  }

  async findByIdempotencyKey(key: string): Promise<TaskDoc | null> {
    const doc = await TaskModel.findOne({ idempotencyKey: key }).lean();
    return doc ? this.toTaskDoc(doc) : null;
  }

  async createRun(data: CreateTaskRunData): Promise<TaskRunDoc> {
    const doc = await TaskRunModel.create(data);
    return this.toRunDoc(doc.toObject());
  }

  async updateRun(id: string, data: Partial<Omit<TaskRunDoc, 'id'>>): Promise<TaskRunDoc> {
    const doc = await TaskRunModel.findByIdAndUpdate(id, { $set: data }, { new: true }).lean();
    if (!doc) throw new Error(`TaskRun ${id} not found`);
    return this.toRunDoc(doc);
  }

  async createIdempotencyKey(_key: string, _taskId: string): Promise<boolean> {
    // The unique sparse index on Task.idempotencyKey enforces uniqueness.
    // This method exists for interface compatibility; actual enforcement happens at create().
    return true;
  }
}
