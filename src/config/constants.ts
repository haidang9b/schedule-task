export const QUEUE_NAME = 'task-queue';
export const JOB_NAME = 'run-task';

export const DEFAULT_MAX_RETRIES = 3;
export const DEFAULT_RETRY_DELAY_MS = 5000;
export const DEFAULT_TIMEOUT_MS = 30000;
export const WORKER_CONCURRENCY = 5;
export const WORKER_LOCK_DURATION = 120000; // 2 minutes — covers longest task timeout

export const ALLOWED_FILE_ROOT = process.env.ALLOWED_FILE_ROOT ?? '/tmp/schedule-task-files';
