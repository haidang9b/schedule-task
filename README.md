# Schedule Task Application

A backend Node.js service for creating and managing tasks that execute on a schedule — one-time or recurring — with retry, timeout, idempotency, and full observability.

## Tech Stack

| Concern | Choice |
|---|---|
| Runtime | Node.js 20 + TypeScript |
| HTTP Framework | **Express v4** |
| Queue / Scheduler | BullMQ + Redis |
| Database | **MongoDB + Mongoose** |
| Testing | Vitest + Supertest |
| API Docs | OpenAPI 3 / Swagger UI at `/docs` |
| Email (dev) | Mailpit (SMTP catch-all) |

## Prerequisites

- Node.js 20+
- Docker & Docker Compose v2
- (For local dev without Docker) MongoDB 7+ and Redis 7+

## Quick Start — Docker Compose

```bash
# 1. Enter the project directory
cd schedule-task-app

# 2. Start all services (app + MongoDB + Redis + Mailpit)
docker compose up --build

# 3. API:        http://localhost:3000
# 4. Swagger UI: http://localhost:3000/docs
# 5. Mailpit:    http://localhost:8025  (inspect sent emails)
```

## Local Development

```bash
# 1. Install dependencies
npm install

# 2. Copy and configure environment variables
cp .env.example .env
# Edit .env — set MONGODB_URI and REDIS_URL at minimum

# 3. Start MongoDB and Redis via Docker
docker compose up db redis -d

# 4. Start the dev server with hot-reload
npm run dev
```

## Running Tests

```bash
# Run all tests (unit + integration)
npm test

# Run with HTML coverage report
npm run test:coverage

# Watch mode (re-runs on file save)
npm run test:watch
```

Tests use mocked Mongoose models and BullMQ — no real database or Redis required to run them.

## API Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | Always 200 — uptime check |
| `GET` | `/ready` | 200 if DB + Redis are reachable, 503 otherwise |
| `GET` | `/docs` | Swagger UI |
| `POST` | `/api/schedules` | Create a scheduled task |
| `POST` | `/api/schedules/push` | Push a task from an external system (idempotent) |
| `GET` | `/api/schedules` | List tasks — supports `?status=PENDING&page=1&limit=20` |
| `GET` | `/api/schedules/:id` | Get task details + full run history |
| `PATCH` | `/api/schedules/:id/cancel` | Cancel or pause a task |

### Correlation ID

Every request and job execution is tagged with a `correlationId`. Pass `x-correlation-id: <your-id>` in the request header to propagate your own trace ID, or the server assigns a UUID automatically. The same ID appears in the response header, in all log lines, and in the `TaskRun` database record for that execution.

### Task Types & Payload Schemas

**FILE_READ** — Read a file and capture its metadata
```json
{
  "name": "Read config",
  "type": "FILE_READ",
  "payload": {
    "filePath": "/tmp/schedule-task-files/config.txt",
    "encoding": "utf8"
  },
  "scheduleAt": "2026-06-16T08:00:00Z"
}
```

**FILE_IMPORT** — Parse CSV/XLSX files and report row counts per file
```json
{
  "name": "Import sales data",
  "type": "FILE_IMPORT",
  "payload": {
    "filePaths": [
      "/tmp/schedule-task-files/sales-jan.csv",
      "/tmp/schedule-task-files/sales-feb.csv"
    ],
    "format": "csv"
  },
  "cronExpr": "0 2 * * *"
}
```

**FORM_FILL** — Render a Handlebars template with data
```json
{
  "name": "Generate monthly report",
  "type": "FORM_FILL",
  "payload": {
    "template": "Hello {{name}}, your report for {{month}} is ready.",
    "data": { "name": "Alice", "month": "June" },
    "outputPath": "/tmp/schedule-task-files/report-june.txt"
  },
  "scheduleAt": "2026-06-16T09:00:00Z"
}
```

**EMAIL** — Send an email via SMTP
```json
{
  "name": "Weekly digest",
  "type": "EMAIL",
  "payload": {
    "to": ["alice@example.com"],
    "cc": ["manager@example.com"],
    "subject": "Weekly Digest",
    "body": "<h1>Your weekly summary</h1>",
    "bodyType": "html"
  },
  "cronExpr": "0 8 * * 1"
}
```

### Scheduling Fields

| Field | Type | Description |
|---|---|---|
| `scheduleAt` | ISO 8601 string | Run once at this UTC timestamp |
| `cronExpr` | 5-field cron string | Run repeatedly on this schedule |

Exactly one of `scheduleAt` or `cronExpr` must be provided.

### Push with Idempotency Key

Use `/api/schedules/push` when an external system may retry the same request. Pass a unique `idempotencyKey` — the first call creates the task (HTTP 201), subsequent calls with the same key return the original task (HTTP 200) without creating a duplicate.

```bash
curl -X POST http://localhost:3000/api/schedules/push \
  -H "Content-Type: application/json" \
  -H "x-correlation-id: my-trace-id" \
  -d '{
    "name": "Sync from ERP",
    "type": "FILE_IMPORT",
    "payload": {
      "filePaths": ["/tmp/schedule-task-files/erp-export.csv"],
      "format": "csv"
    },
    "scheduleAt": "2026-06-16T20:00:00Z",
    "idempotencyKey": "erp-sync-2026-06-16"
  }'
```

### Cancel / Pause

```bash
# Cancel a task (removes it from the queue permanently)
curl -X PATCH http://localhost:3000/api/schedules/<id>/cancel \
  -H "Content-Type: application/json" \
  -d '{ "action": "cancel" }'

# Pause a task (can be re-queued later)
curl -X PATCH http://localhost:3000/api/schedules/<id>/cancel \
  -H "Content-Type: application/json" \
  -d '{ "action": "pause" }'
```

## Environment Variables

See [.env.example](.env.example) for all variables and defaults.

| Variable | Default | Description |
|---|---|---|
| `MONGODB_URI` | — | MongoDB connection string (required) |
| `REDIS_URL` | `redis://localhost:6379` | Redis URL for BullMQ |
| `PORT` | `3000` | HTTP server port |
| `ALLOWED_FILE_ROOT` | `/tmp/schedule-task-files` | File tasks may only access paths under this root |
| `SMTP_HOST` | `localhost` | SMTP server host |
| `SMTP_PORT` | `1025` | SMTP server port |
| `SMTP_FROM` | `noreply@schedule-task.local` | Sender address for email tasks |
| `WORKER_CONCURRENCY` | `5` | Parallel job slots in the BullMQ worker |
| `LOG_LEVEL` | `info` | Pino log level (`debug`, `info`, `warn`, `error`) |

## Project Structure

```
src/
├── app.ts                  # Express app factory — wires middleware, routes, error handler
├── server.ts               # Entry point — connects DB/Redis, starts worker, listens
├── config/
│   ├── env.ts              # Zod env schema
│   └── constants.ts        # Queue name, default retry/timeout values
├── middleware/
│   ├── correlation.middleware.ts   # Assigns x-correlation-id to every request
│   └── not-found.middleware.ts     # 404 catch-all
├── models/
│   ├── task.model.ts               # Mongoose schema/model for Task
│   └── task-run.model.ts           # Mongoose schema/model for TaskRun
├── plugins/
│   ├── mongoose.ts         # MongoDB connection factory
│   └── bullmq.ts           # Queue + IORedis factory functions
├── routes/
│   ├── health.route.ts     # GET /health, GET /ready
│   └── schedules/
│       └── index.route.ts  # Express Router for /api/schedules
├── controllers/
│   └── schedule.controller.ts     # HTTP handlers (thin — delegates to service)
├── services/
│   ├── schedule.service.ts        # Core business logic
│   └── idempotency.service.ts     # Idempotency key check/store
├── repositories/
│   └── schedule.repository.ts     # All Mongoose calls + IScheduleRepository interface
├── queue/
│   ├── worker-manager.ts          # BullMQ worker — processor dispatch, run lifecycle
│   └── processors/
│       ├── base.processor.ts      # Abstract class with Promise.race timeout
│       ├── file-read.processor.ts
│       ├── file-import.processor.ts
│       ├── form-fill.processor.ts
│       └── email.processor.ts
├── validators/
│   ├── payload.validator.ts       # Dispatches to correct AJV schema by task type
│   └── schemas/                   # JSON Schema per task type
├── errors/
│   ├── app-error.ts
│   ├── error-codes.ts
│   └── error-handler.ts           # Express 4-param error handler
├── docs/
│   └── openapi.ts                 # OpenAPI 3 spec object (served via swagger-ui-express)
└── types/
    ├── task.types.ts              # TaskType/TaskStatus enums, TaskDoc/TaskRunDoc interfaces
    ├── job.types.ts               # BullMQ job data shape
    └── express.d.ts               # Augments Express.Request with correlationId
```

See [docs/architecture.md](docs/architecture.md) for the full architecture and flow diagrams.
