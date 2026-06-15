import { Job } from 'bullmq';
import nodemailer from 'nodemailer';
import { BaseProcessor } from './base.processor';
import { TaskJobData, ProcessorResult } from '../../types/job.types';
import { EmailPayload } from '../../types/task.types';
import { getEnv } from '../../config/env';

export class EmailProcessor extends BaseProcessor {
  async execute(job: Job<TaskJobData>): Promise<ProcessorResult> {
    const payload = job.data.payload as EmailPayload;
    const { to, cc, subject, body, bodyType = 'text', attachments } = payload;
    const env = getEnv();

    const transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    });

    const mailOptions = {
      from: env.SMTP_FROM,
      to: to.join(', '),
      cc: cc?.join(', '),
      subject,
      [bodyType === 'html' ? 'html' : 'text']: body,
      attachments: attachments?.map((a) => ({ filename: a.filename, path: a.path })),
    };

    const info = await transporter.sendMail(mailOptions);

    return {
      success: true,
      data: {
        messageId: info.messageId,
        accepted: info.accepted,
        rejected: info.rejected,
        sentAt: new Date().toISOString(),
      },
    };
  }
}
