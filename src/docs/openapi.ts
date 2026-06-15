import { TaskType, TaskStatus } from '../types/task.types';

const taskTypeEnum = Object.values(TaskType);
const taskStatusEnum = Object.values(TaskStatus);

// ── Reusable component schemas ──────────────────────────────────────────────

const errorSchema = {
  type: 'object',
  properties: {
    error: {
      type: 'object',
      properties: {
        code: { type: 'string', example: 'TASK_NOT_FOUND' },
        message: { type: 'string', example: 'Task abc-123 not found' },
        details: {},
      },
    },
    correlationId: { type: 'string', format: 'uuid', example: 'f47ac10b-58cc-4372-a567-0e02b2c3d479' },
  },
};

const taskRunSchema = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
    taskId: { type: 'string', format: 'uuid' },
    status: { type: 'string', enum: taskStatusEnum },
    attempt: { type: 'integer', example: 1 },
    correlationId: { type: 'string', format: 'uuid' },
    startedAt: { type: 'string', format: 'date-time' },
    finishedAt: { type: 'string', format: 'date-time', nullable: true },
    durationMs: { type: 'integer', example: 423, nullable: true },
    result: { type: 'object', nullable: true, description: 'Processor output — shape varies by task type' },
    errorMessage: { type: 'string', nullable: true },
  },
};

const taskSchema = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid', example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' },
    name: { type: 'string', example: 'Read daily config' },
    type: { type: 'string', enum: taskTypeEnum, example: 'FILE_READ' },
    payload: { type: 'object', description: 'Task-type-specific payload (see task type schemas below)' },
    status: { type: 'string', enum: taskStatusEnum, example: 'PENDING' },
    scheduleAt: { type: 'string', format: 'date-time', nullable: true, example: '2026-06-16T08:00:00Z' },
    cronExpr: { type: 'string', nullable: true, example: '0 8 * * 1' },
    idempotencyKey: { type: 'string', nullable: true, example: 'erp-sync-2026-06-16' },
    maxRetries: { type: 'integer', example: 3 },
    retryCount: { type: 'integer', example: 0 },
    retryDelay: { type: 'integer', example: 5000, description: 'Base delay between retries in ms' },
    timeoutMs: { type: 'integer', example: 30000, description: 'Per-execution timeout in ms' },
    bullJobId: { type: 'string', nullable: true },
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' },
    cancelledAt: { type: 'string', format: 'date-time', nullable: true },
    pausedAt: { type: 'string', format: 'date-time', nullable: true },
    runs: { type: 'array', items: taskRunSchema },
  },
};

// ── Payload schemas per task type ────────────────────────────────────────────

const fileReadPayloadSchema = {
  type: 'object',
  required: ['filePath'],
  properties: {
    filePath: {
      type: 'string',
      description: 'Absolute path to the file (must be under ALLOWED_FILE_ROOT)',
      example: '/tmp/schedule-task-files/config.txt',
    },
    encoding: {
      type: 'string',
      enum: ['utf8', 'latin1', 'ascii'],
      default: 'utf8',
    },
  },
};

const fileImportPayloadSchema = {
  type: 'object',
  required: ['filePaths', 'format'],
  properties: {
    filePaths: {
      type: 'array',
      items: { type: 'string' },
      minItems: 1,
      example: ['/tmp/schedule-task-files/sales-jan.csv', '/tmp/schedule-task-files/sales-feb.csv'],
    },
    format: { type: 'string', enum: ['csv', 'xlsx'] },
    targetCollection: { type: 'string', description: 'Optional label for the import batch' },
  },
};

const formFillPayloadSchema = {
  type: 'object',
  required: ['template', 'data'],
  properties: {
    template: {
      type: 'string',
      description: 'Handlebars template string',
      example: 'Hello {{name}}, your report for {{month}} is ready.',
    },
    data: {
      type: 'object',
      description: 'Key-value pairs injected into the template',
      example: { name: 'Alice', month: 'June' },
    },
    outputPath: {
      type: 'string',
      description: 'If provided, rendered output is written to this file path',
      example: '/tmp/schedule-task-files/report-june.txt',
    },
  },
};

const emailPayloadSchema = {
  type: 'object',
  required: ['to', 'subject', 'body'],
  properties: {
    to: {
      type: 'array',
      items: { type: 'string', format: 'email' },
      minItems: 1,
      example: ['alice@example.com'],
    },
    cc: {
      type: 'array',
      items: { type: 'string', format: 'email' },
      example: ['manager@example.com'],
    },
    subject: { type: 'string', example: 'Weekly Digest' },
    body: { type: 'string', example: '<h1>Your weekly summary</h1>' },
    bodyType: { type: 'string', enum: ['text', 'html'], default: 'text' },
    attachments: {
      type: 'array',
      items: {
        type: 'object',
        required: ['filename', 'path'],
        properties: {
          filename: { type: 'string', example: 'report.pdf' },
          path: { type: 'string', example: '/tmp/schedule-task-files/report.pdf' },
        },
      },
    },
  },
};

// ── Shared request body fields ───────────────────────────────────────────────

const commonTaskFields = {
  name: { type: 'string', minLength: 1, example: 'Read daily config' },
  scheduleAt: {
    type: 'string',
    format: 'date-time',
    description: 'One-time execution — ISO 8601 UTC timestamp. Provide either this or cronExpr.',
    example: '2026-06-16T08:00:00Z',
  },
  cronExpr: {
    type: 'string',
    description: 'Recurring execution — standard 5-field cron expression. Provide either this or scheduleAt.',
    example: '0 8 * * 1',
  },
  maxRetries: { type: 'integer', minimum: 0, maximum: 10, default: 3 },
  retryDelay: { type: 'integer', minimum: 1000, default: 5000, description: 'Base retry delay in ms (exponential backoff)' },
  timeoutMs: { type: 'integer', minimum: 1000, default: 30000, description: 'Per-attempt timeout in ms' },
};

// ── Full spec ────────────────────────────────────────────────────────────────

export const openApiSpec = {
  openapi: '3.0.0',
  info: {
    title: 'Schedule Task API',
    description: `
API for creating and managing tasks that execute on a schedule.

## Scheduling
- **One-time**: provide \`scheduleAt\` with an ISO 8601 UTC timestamp
- **Recurring**: provide \`cronExpr\` with a standard 5-field cron expression (e.g. \`0 8 * * 1\` = every Monday at 08:00)
- Exactly one of the two must be provided.

## Task Types
| Type | Description |
|------|-------------|
| \`FILE_READ\` | Read a file and capture its metadata |
| \`FILE_IMPORT\` | Parse CSV or XLSX files and report row counts |
| \`FORM_FILL\` | Render a Handlebars template with data |
| \`EMAIL\` | Send an email via SMTP |

## Idempotency
Use \`POST /api/schedules/push\` with a unique \`idempotencyKey\` when an external system may retry the same request. The first call returns HTTP 201; subsequent calls with the same key return HTTP 200 with the original task — no duplicate execution.

## Correlation ID
Pass \`x-correlation-id\` in the request header to propagate your trace ID. If omitted, the server generates a UUID. The same ID is returned in the response header and stored on every log line and \`TaskRun\` record.
    `.trim(),
    version: '1.0.0',
  },
  tags: [
    { name: 'Health', description: 'Liveness and readiness probes' },
    { name: 'Schedules', description: 'Create, query, and manage scheduled tasks' },
  ],
  components: {
    parameters: {
      CorrelationId: {
        in: 'header',
        name: 'x-correlation-id',
        schema: { type: 'string', format: 'uuid' },
        required: false,
        description: 'Client-supplied trace ID. Server generates one if omitted.',
      },
      TaskId: {
        in: 'path',
        name: 'id',
        required: true,
        schema: { type: 'string', format: 'uuid' },
        description: 'Task UUID',
      },
    },
    schemas: {
      Task: taskSchema,
      TaskRun: taskRunSchema,
      Error: errorSchema,
      FileReadPayload: fileReadPayloadSchema,
      FileImportPayload: fileImportPayloadSchema,
      FormFillPayload: formFillPayloadSchema,
      EmailPayload: emailPayloadSchema,
    },
    examples: {
      FileReadTask: {
        summary: 'FILE_READ — read a config file once',
        value: {
          name: 'Read app config',
          type: 'FILE_READ',
          payload: { filePath: '/tmp/schedule-task-files/config.txt', encoding: 'utf8' },
          scheduleAt: '2026-06-16T08:00:00Z',
        },
      },
      FileImportTask: {
        summary: 'FILE_IMPORT — import CSV files on a daily cron',
        value: {
          name: 'Import sales data',
          type: 'FILE_IMPORT',
          payload: {
            filePaths: ['/tmp/schedule-task-files/sales-jan.csv'],
            format: 'csv',
          },
          cronExpr: '0 2 * * *',
        },
      },
      FormFillTask: {
        summary: 'FORM_FILL — render a Handlebars template',
        value: {
          name: 'Generate monthly report',
          type: 'FORM_FILL',
          payload: {
            template: 'Hello {{name}}, your report for {{month}} is ready.',
            data: { name: 'Alice', month: 'June' },
            outputPath: '/tmp/schedule-task-files/report-june.txt',
          },
          scheduleAt: '2026-06-16T09:00:00Z',
        },
      },
      EmailTask: {
        summary: 'EMAIL — send a weekly digest email',
        value: {
          name: 'Weekly digest',
          type: 'EMAIL',
          payload: {
            to: ['alice@example.com'],
            cc: ['manager@example.com'],
            subject: 'Weekly Digest',
            body: '<h1>Your weekly summary</h1>',
            bodyType: 'html',
          },
          cronExpr: '0 8 * * 1',
        },
      },
    },
  },
  paths: {
    '/health': {
      get: {
        tags: ['Health'],
        summary: 'Liveness check',
        description: 'Always returns 200. Use this for container health checks.',
        responses: {
          200: {
            description: 'Service is running',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: { type: 'string', example: 'ok' },
                    uptime: { type: 'number', description: 'Process uptime in seconds', example: 142.5 },
                    timestamp: { type: 'string', format: 'date-time' },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/ready': {
      get: {
        tags: ['Health'],
        summary: 'Readiness check',
        description: 'Returns 200 only when both PostgreSQL and Redis are reachable. Returns 503 otherwise.',
        responses: {
          200: {
            description: 'All dependencies healthy',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: { type: 'string', example: 'ready' },
                    checks: {
                      type: 'object',
                      properties: {
                        database: { type: 'string', example: 'ok' },
                        redis: { type: 'string', example: 'ok' },
                      },
                    },
                  },
                },
              },
            },
          },
          503: {
            description: 'One or more dependencies unavailable',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: { type: 'string', example: 'not_ready' },
                    checks: {
                      type: 'object',
                      properties: {
                        database: { type: 'string', example: 'error' },
                        redis: { type: 'string', example: 'ok' },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/api/schedules': {
      post: {
        tags: ['Schedules'],
        summary: 'Create a scheduled task',
        description: 'Creates a task and enqueues it. Provide `scheduleAt` for a one-time run or `cronExpr` for a recurring schedule.',
        parameters: [{ $ref: '#/components/parameters/CorrelationId' }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'type', 'payload'],
                properties: {
                  ...commonTaskFields,
                  type: { type: 'string', enum: taskTypeEnum },
                  payload: {
                    description: 'Shape depends on `type`. See examples.',
                    oneOf: [
                      { title: 'FILE_READ payload', ...fileReadPayloadSchema },
                      { title: 'FILE_IMPORT payload', ...fileImportPayloadSchema },
                      { title: 'FORM_FILL payload', ...formFillPayloadSchema },
                      { title: 'EMAIL payload', ...emailPayloadSchema },
                    ],
                  },
                },
              },
              examples: {
                FILE_READ: { $ref: '#/components/examples/FileReadTask' },
                FILE_IMPORT: { $ref: '#/components/examples/FileImportTask' },
                FORM_FILL: { $ref: '#/components/examples/FormFillTask' },
                EMAIL: { $ref: '#/components/examples/EmailTask' },
              },
            },
          },
        },
        responses: {
          201: {
            description: 'Task created and enqueued',
            content: {
              'application/json': {
                schema: { type: 'object', properties: { data: { $ref: '#/components/schemas/Task' } } },
              },
            },
          },
          400: {
            description: 'Validation error (invalid payload, missing schedule, unknown task type)',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
        },
      },
      get: {
        tags: ['Schedules'],
        summary: 'List tasks',
        description: 'Returns a paginated list of tasks, optionally filtered by status.',
        parameters: [
          { $ref: '#/components/parameters/CorrelationId' },
          { in: 'query', name: 'status', schema: { type: 'string', enum: taskStatusEnum }, description: 'Filter by task status' },
          { in: 'query', name: 'page', schema: { type: 'integer', minimum: 1, default: 1 } },
          { in: 'query', name: 'limit', schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 } },
        ],
        responses: {
          200: {
            description: 'Paginated task list',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    data: {
                      type: 'object',
                      properties: {
                        tasks: { type: 'array', items: { $ref: '#/components/schemas/Task' } },
                        total: { type: 'integer', example: 42 },
                        page: { type: 'integer', example: 1 },
                        limit: { type: 'integer', example: 20 },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/api/schedules/push': {
      post: {
        tags: ['Schedules'],
        summary: 'Push a task from an external system (idempotent)',
        description: 'Same as POST /api/schedules but requires an `idempotencyKey`. Calling with the same key multiple times returns the original task without creating a duplicate. Returns 201 on first call, 200 on repeat calls.',
        parameters: [{ $ref: '#/components/parameters/CorrelationId' }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'type', 'payload', 'idempotencyKey'],
                properties: {
                  ...commonTaskFields,
                  type: { type: 'string', enum: taskTypeEnum },
                  payload: {
                    description: 'Shape depends on `type`. See examples.',
                    oneOf: [
                      { title: 'FILE_READ payload', ...fileReadPayloadSchema },
                      { title: 'FILE_IMPORT payload', ...fileImportPayloadSchema },
                      { title: 'FORM_FILL payload', ...formFillPayloadSchema },
                      { title: 'EMAIL payload', ...emailPayloadSchema },
                    ],
                  },
                  idempotencyKey: {
                    type: 'string',
                    minLength: 1,
                    description: 'Unique key from the caller — same key always returns the same task',
                    example: 'erp-sync-2026-06-16',
                  },
                },
              },
              examples: {
                PushFileImport: {
                  summary: 'Push a FILE_IMPORT task with idempotency key',
                  value: {
                    name: 'Sync from ERP',
                    type: 'FILE_IMPORT',
                    payload: {
                      filePaths: ['/tmp/schedule-task-files/erp-export.csv'],
                      format: 'csv',
                    },
                    scheduleAt: '2026-06-16T20:00:00Z',
                    idempotencyKey: 'erp-sync-2026-06-16',
                  },
                },
              },
            },
          },
        },
        responses: {
          201: {
            description: 'Task created (first call with this key)',
            content: { 'application/json': { schema: { type: 'object', properties: { data: { $ref: '#/components/schemas/Task' } } } } },
          },
          200: {
            description: 'Existing task returned (duplicate key — no new task created)',
            content: { 'application/json': { schema: { type: 'object', properties: { data: { $ref: '#/components/schemas/Task' } } } } },
          },
          400: {
            description: 'Missing or invalid fields',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
        },
      },
    },
    '/api/schedules/{id}': {
      get: {
        tags: ['Schedules'],
        summary: 'Get a task by ID',
        description: 'Returns the task and its full execution run history.',
        parameters: [
          { $ref: '#/components/parameters/CorrelationId' },
          { $ref: '#/components/parameters/TaskId' },
        ],
        responses: {
          200: {
            description: 'Task with run history',
            content: { 'application/json': { schema: { type: 'object', properties: { data: { $ref: '#/components/schemas/Task' } } } } },
          },
          404: {
            description: 'Task not found',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
        },
      },
    },
    '/api/schedules/{id}/cancel': {
      patch: {
        tags: ['Schedules'],
        summary: 'Cancel or pause a task',
        description: '**cancel** (default): removes the job from the queue permanently — the task cannot be re-run.\n\n**pause**: removes the pending job but keeps the task record with status PAUSED so it can be re-queued later.',
        parameters: [
          { $ref: '#/components/parameters/CorrelationId' },
          { $ref: '#/components/parameters/TaskId' },
        ],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  action: {
                    type: 'string',
                    enum: ['cancel', 'pause'],
                    default: 'cancel',
                    description: '`cancel` — terminal. `pause` — suspends execution, keeps the task record.',
                  },
                },
              },
              examples: {
                Cancel: { summary: 'Cancel task', value: { action: 'cancel' } },
                Pause: { summary: 'Pause task', value: { action: 'pause' } },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Task updated',
            content: { 'application/json': { schema: { type: 'object', properties: { data: { $ref: '#/components/schemas/Task' } } } } },
          },
          400: {
            description: 'Task is already in a terminal state (SUCCESS, FAILED, CANCELLED)',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
          404: {
            description: 'Task not found',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
          },
        },
      },
    },
  },
};
