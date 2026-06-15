import { Job } from 'bullmq';
import path from 'path';
import fs from 'fs/promises';
import Handlebars from 'handlebars';
import { BaseProcessor } from './base.processor';
import { TaskJobData, ProcessorResult } from '../../types/job.types';
import { FormFillPayload } from '../../types/task.types';

export class FormFillProcessor extends BaseProcessor {
  async execute(job: Job<TaskJobData>): Promise<ProcessorResult> {
    const payload = job.data.payload as FormFillPayload;
    const { template, data, outputPath } = payload;

    const compiled = Handlebars.compile(template);
    const rendered = compiled(data);

    if (outputPath) {
      await fs.mkdir(path.dirname(outputPath), { recursive: true });
      await fs.writeFile(outputPath, rendered, 'utf8');
    }

    return {
      success: true,
      data: {
        rendered: rendered.slice(0, 1000), // preview
        length: rendered.length,
        outputPath: outputPath ?? null,
      },
    };
  }
}
