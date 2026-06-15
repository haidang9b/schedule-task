import { describe, it, expect } from 'vitest';
import { validatePayload } from '../../../src/validators/payload.validator';
import { TaskType } from '../../../src/types/task.types';
import { AppError } from '../../../src/errors/app-error';

describe('validatePayload', () => {
  describe('FILE_READ', () => {
    it('accepts valid payload', () => {
      expect(() => validatePayload(TaskType.FILE_READ, { filePath: '/tmp/test.txt' })).not.toThrow();
    });

    it('accepts optional encoding', () => {
      expect(() =>
        validatePayload(TaskType.FILE_READ, { filePath: '/tmp/test.txt', encoding: 'utf8' }),
      ).not.toThrow();
    });

    it('rejects missing filePath', () => {
      expect(() => validatePayload(TaskType.FILE_READ, {})).toThrow(AppError);
    });

    it('rejects invalid encoding', () => {
      expect(() =>
        validatePayload(TaskType.FILE_READ, { filePath: '/tmp/test.txt', encoding: 'invalid' }),
      ).toThrow(AppError);
    });
  });

  describe('FILE_IMPORT', () => {
    it('accepts valid csv payload', () => {
      expect(() =>
        validatePayload(TaskType.FILE_IMPORT, { filePaths: ['/tmp/a.csv'], format: 'csv' }),
      ).not.toThrow();
    });

    it('rejects empty filePaths', () => {
      expect(() => validatePayload(TaskType.FILE_IMPORT, { filePaths: [], format: 'csv' })).toThrow(AppError);
    });
  });

  describe('FORM_FILL', () => {
    it('accepts valid payload', () => {
      expect(() =>
        validatePayload(TaskType.FORM_FILL, { template: 'Hello {{name}}', data: { name: 'World' } }),
      ).not.toThrow();
    });

    it('rejects missing template', () => {
      expect(() => validatePayload(TaskType.FORM_FILL, { data: {} })).toThrow(AppError);
    });
  });

  describe('EMAIL', () => {
    it('accepts valid payload', () => {
      expect(() =>
        validatePayload(TaskType.EMAIL, {
          to: ['test@example.com'],
          subject: 'Hello',
          body: 'World',
        }),
      ).not.toThrow();
    });

    it('rejects missing to', () => {
      expect(() => validatePayload(TaskType.EMAIL, { subject: 'Hello', body: 'World' })).toThrow(AppError);
    });

    it('rejects empty to array', () => {
      expect(() => validatePayload(TaskType.EMAIL, { to: [], subject: 'Hello', body: 'World' })).toThrow(AppError);
    });
  });
});
