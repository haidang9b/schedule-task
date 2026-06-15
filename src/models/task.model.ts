import mongoose, { Schema } from 'mongoose';
import { randomUUID } from 'crypto';
import { TaskType, TaskStatus } from '../types/task.types';

const taskSchema = new Schema(
  {
    _id: { type: String, default: () => randomUUID() },
    name: { type: String, required: true },
    type: { type: String, enum: Object.values(TaskType), required: true },
    payload: { type: Schema.Types.Mixed, required: true },
    status: { type: String, enum: Object.values(TaskStatus), default: TaskStatus.PENDING },
    scheduleAt: { type: Date, default: null },
    cronExpr: { type: String, default: null },
    idempotencyKey: { type: String },
    maxRetries: { type: Number, default: 3 },
    retryCount: { type: Number, default: 0 },
    retryDelay: { type: Number, default: 5000 },
    timeoutMs: { type: Number, default: 30000 },
    lastRunAt: { type: Date, default: null },
    nextRunAt: { type: Date, default: null },
    bullJobId: { type: String, default: null },
    cancelledAt: { type: Date, default: null },
    pausedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

taskSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });
taskSchema.index({ status: 1 });
taskSchema.index({ createdAt: -1 });

export const TaskModel = mongoose.models['Task'] ?? mongoose.model('Task', taskSchema);
