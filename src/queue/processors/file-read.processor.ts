import { Job } from 'bullmq';
import path from 'path';
import fs from 'fs/promises';
import { BaseProcessor } from './base.processor';
import { TaskJobData, ProcessorResult } from '../../types/job.types';
import { FileReadPayload } from '../../types/task.types';
import { AppError } from '../../errors/app-error';
import { ErrorCodes } from '../../errors/error-codes';
import { ALLOWED_FILE_ROOT } from '../../config/constants';

export class FileReadProcessor extends BaseProcessor {
  async execute(job: Job<TaskJobData>): Promise<ProcessorResult> {
    const payload = job.data.payload as FileReadPayload;
    const { filePath, encoding = 'utf8' } = payload;

    const resolved = path.resolve(filePath);
    const allowedRoot = path.resolve(ALLOWED_FILE_ROOT);

    if (!resolved.startsWith(allowedRoot)) {
      throw new AppError(ErrorCodes.FILE_OUTSIDE_ROOT, 403, { filePath }, 'File path is outside allowed root');
    }

    try {
      await fs.access(resolved);
    } catch {
      throw new AppError(ErrorCodes.FILE_NOT_FOUND, 404, { filePath }, `File not found: ${filePath}`);
    }

    const stat = await fs.stat(resolved);
    const content = await fs.readFile(resolved, encoding as BufferEncoding);

    return {
      success: true,
      data: {
        filePath: resolved,
        size: stat.size,
        encoding,
        preview: content.slice(0, 500),
        lines: content.split('\n').length,
      },
    };
  }
}
