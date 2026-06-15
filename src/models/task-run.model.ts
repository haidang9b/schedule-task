import mongoose, { Schema } from 'mongoose';
import { randomUUID } from 'crypto';
import { TaskStatus } from '../types/task.types';

const taskRunSchema = new Schema(
  {
    _id: { type: String, default: () => randomUUID() },
    taskId: { type: String, required: true, index: true },
    status: { type: String, enum: Object.values(TaskStatus), required: true },
    attempt: { type: Number, required: true },
    correlationId: { type: String, required: true },
    startedAt: { type: Date, required: true },
    finishedAt: { type: Date, default: null },
    durationMs: { type: Number, default: null },
    result: { type: Schema.Types.Mixed, default: null },
    errorMessage: { type: String, default: null },
    errorStack: { type: String, default: null },
  },
  { timestamps: true, versionKey: false },
);

export const TaskRunModel = mongoose.models['TaskRun'] ?? mongoose.model('TaskRun', taskRunSchema);
