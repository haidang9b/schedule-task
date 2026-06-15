import { Job } from 'bullmq';
import path from 'path';
import fs from 'fs/promises';
import { parse as csvParse } from 'csv-parse/sync';
import { BaseProcessor } from './base.processor';
import { TaskJobData, ProcessorResult } from '../../types/job.types';
import { FileImportPayload } from '../../types/task.types';
import { ALLOWED_FILE_ROOT } from '../../config/constants';
import { AppError } from '../../errors/app-error';
import { ErrorCodes } from '../../errors/error-codes';

interface FileResult {
  path: string;
  status: 'success' | 'failed';
  rows?: number;
  error?: string;
}

export class FileImportProcessor extends BaseProcessor {
  async execute(job: Job<TaskJobData>): Promise<ProcessorResult> {
    const payload = job.data.payload as FileImportPayload;
    const { filePaths, format } = payload;

    const allowedRoot = path.resolve(ALLOWED_FILE_ROOT);
    const results: FileResult[] = [];
    let parsed = 0;
    let failed = 0;

    for (const filePath of filePaths) {
      const resolved = path.resolve(filePath);
      if (!resolved.startsWith(allowedRoot)) {
        results.push({ path: filePath, status: 'failed', error: 'Path outside allowed root' });
        failed++;
        continue;
      }

      try {
        const buffer = await fs.readFile(resolved);
        let rows = 0;

        if (format === 'csv') {
          const records = csvParse(buffer, { columns: true, skip_empty_lines: true });
          rows = (records as unknown[]).length;
        } else if (format === 'xlsx') {
          // Dynamic import to avoid bundling issues
          const XLSX = await import('xlsx');
          const workbook = XLSX.read(buffer, { type: 'buffer' });
          const sheetName = workbook.SheetNames[0];
          const sheet = workbook.Sheets[sheetName];
          const data = XLSX.utils.sheet_to_json(sheet);
          rows = data.length;
        } else {
          throw new AppError(ErrorCodes.INVALID_PAYLOAD, 400, undefined, `Unsupported format: ${format}`);
        }

        results.push({ path: filePath, status: 'success', rows });
        parsed++;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        results.push({ path: filePath, status: 'failed', error: message });
        failed++;
      }
    }

    return {
      success: failed === 0,
      data: { parsed, failed, total: filePaths.length, files: results },
      message: `Processed ${filePaths.length} files: ${parsed} success, ${failed} failed`,
    };
  }
}
