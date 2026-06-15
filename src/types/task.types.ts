export enum TaskType {
  FILE_READ = 'FILE_READ',
  FILE_IMPORT = 'FILE_IMPORT',
  FORM_FILL = 'FORM_FILL',
  EMAIL = 'EMAIL',
}

export enum TaskStatus {
  PENDING = 'PENDING',
  RUNNING = 'RUNNING',
  SUCCESS = 'SUCCESS',
  FAILED = 'FAILED',
  RETRYING = 'RETRYING',
  CANCELLED = 'CANCELLED',
  PAUSED = 'PAUSED',
}

export interface FileReadPayload {
  filePath: string;
  encoding?: 'utf8' | 'latin1' | 'ascii';
}

export interface FileImportPayload {
  filePaths: string[];
  format: 'csv' | 'xlsx';
  targetCollection?: string;
}

export interface FormFillPayload {
  template: string;
  data: Record<string, unknown>;
  outputPath?: string;
}

export interface EmailPayload {
  to: string[];
  cc?: string[];
  subject: string;
  body: string;
  bodyType?: 'text' | 'html';
  attachments?: Array<{ filename: string; path: string }>;
}

export type TaskPayload = FileReadPayload | FileImportPayload | FormFillPayload | EmailPayload;

export interface CreateTaskDto {
  name: string;
  type: TaskType;
  payload: Record<string, unknown>;
  scheduleAt?: string;
  cronExpr?: string;
  maxRetries?: number;
  retryDelay?: number;
  timeoutMs?: number;
}

export interface PushTaskDto extends CreateTaskDto {
  idempotencyKey: string;
}

// ── Plain document types returned by the repository ──────────────────────────

export interface TaskDoc {
  id: string;
  name: string;
  type: string;
  payload: Record<string, unknown>;
  status: TaskStatus;
  scheduleAt: Date | null;
  cronExpr: string | null;
  idempotencyKey: string | null;
  maxRetries: number;
  retryCount: number;
  retryDelay: number;
  timeoutMs: number;
  lastRunAt: Date | null;
  nextRunAt: Date | null;
  bullJobId: string | null;
  createdAt: Date;
  updatedAt: Date;
  cancelledAt: Date | null;
  pausedAt: Date | null;
}

export interface TaskRunDoc {
  id: string;
  taskId: string;
  status: TaskStatus;
  attempt: number;
  correlationId: string;
  startedAt: Date;
  finishedAt: Date | null;
  durationMs: number | null;
  result: Record<string, unknown> | null;
  errorMessage: string | null;
  errorStack: string | null;
  createdAt: Date;
  updatedAt: Date;
}
