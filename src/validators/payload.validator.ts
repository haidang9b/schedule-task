import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import { TaskType } from '../types/task.types';
import { AppError } from '../errors/app-error';
import { fileReadSchema } from './schemas/file-read.schema';
import { fileImportSchema } from './schemas/file-import.schema';
import { formFillSchema } from './schemas/form-fill.schema';
import { emailSchema } from './schemas/email.schema';

const ajv = new Ajv({ allErrors: true });
addFormats(ajv);

const validators: Record<TaskType, ReturnType<typeof ajv.compile>> = {
  [TaskType.FILE_READ]: ajv.compile(fileReadSchema),
  [TaskType.FILE_IMPORT]: ajv.compile(fileImportSchema),
  [TaskType.FORM_FILL]: ajv.compile(formFillSchema),
  [TaskType.EMAIL]: ajv.compile(emailSchema),
};

export function validatePayload(type: TaskType, payload: unknown): void {
  const validate = validators[type];
  if (!validate) {
    throw new AppError('INVALID_PAYLOAD', 400, undefined, `Unknown task type: ${type}`);
  }
  const valid = validate(payload);
  if (!valid) {
    throw new AppError('INVALID_PAYLOAD', 400, validate.errors, `Invalid payload for task type ${type}`);
  }
}
