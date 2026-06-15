import { TaskType } from './task.types';

export interface TaskJobData {
  taskId: string;
  type: TaskType;
  payload: unknown;
  correlationId: string;
  timeoutMs: number;
  attempt: number;
}

export interface ProcessorResult {
  success: boolean;
  data?: unknown;
  message?: string;
}
