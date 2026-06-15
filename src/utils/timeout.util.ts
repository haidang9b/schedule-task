import { AppError } from '../errors/app-error';

export function rejectAfter(ms: number, error?: Error): Promise<never> {
  return new Promise((_, reject) => {
    setTimeout(() => {
      reject(error ?? new AppError('TIMEOUT_ERROR', 408, undefined, `Operation timed out after ${ms}ms`));
    }, ms);
  });
}

export function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return Promise.race([promise, rejectAfter(timeoutMs)]);
}
