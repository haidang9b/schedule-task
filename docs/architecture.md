# Architecture

## System Diagram

```mermaid
graph TD
    Client(["External Client / System"])
    API["Express HTTP API\n:3000"]
    DB[(MongoDB\nTask + TaskRun)]
    Redis[(Redis\nBullMQ Job Store)]
    Worker["BullMQ Worker\n(in-process)"]
    SMTP["SMTP Server\n(email tasks)"]

    Client -->|POST /api/schedules| API
    Client -->|POST /api/schedules/push| API
    Client -->|GET /api/schedules| API
    Client -->|PATCH /api/schedules/:id/cancel| API

    API -->|"INSERT Task (PENDING)"| DB
    API -->|"queue.add(jobId=taskId)"| Redis
    API -->|"READ tasks/runs"| DB

    Redis -->|"fires job when delay expires"| Worker
    Worker -->|"INSERT TaskRun (RUNNING)"| DB
    Worker -->|"Processor dispatch"| Processors
    Worker -->|"UPDATE TaskRun + Task (SUCCESS/FAILED)"| DB

    subgraph Processors
        FR["FileReadProcessor"]
        FI["FileImportProcessor"]
        FF["FormFillProcessor"]
        EM["EmailProcessor"]
    end

    EM -->|"sendMail"| SMTP
```

## Application Layer Diagram

```mermaid
graph LR
    subgraph Express App
        MW["Middleware\ncors · helmet · morgan\ncorrelationId"]
        RT["Routes\n/api/schedules\n/health · /ready\n/docs"]
        CT["Controllers\nScheduleController"]
        SV["Services\nScheduleService\nIdempotencyService"]
        RP["Repository\nScheduleRepository"]
    end

    subgraph Queue Engine
        QM["WorkerManager\nBullMQ Worker"]
        BP["BaseProcessor\ntimeout wrapper"]
        PR["Processors\nFILE_READ · FILE_IMPORT\nFORM_FILL · EMAIL"]
    end

    MW --> RT --> CT --> SV --> RP --> DB[(MongoDB)]
    SV -->|"queue.add"| Redis[(Redis)]
    Redis --> QM --> BP --> PR
    RP -.->|"TaskRun status sync"| QM
```

## Layer Responsibilities

| Layer | Files | Responsibility |
|---|---|---|
| **Middleware** | `src/middleware/**` | CORS, security headers, request logging, correlationId injection |
| **Route** | `src/routes/**` | Express Router — URL binding, delegates to controller |
| **Controller** | `src/controllers/**` | Extract request params, call service, format HTTP response |
| **Service** | `src/services/**` | Business logic: payload validation, DB orchestration, queue enqueue |
| **Repository** | `src/repositories/**` | All Mongoose/DB calls — no business logic |
| **Processor** | `src/queue/processors/**` | Task-type-specific execution logic (file I/O, template rendering, email) |
| **Queue** | `src/queue/worker-manager.ts` | BullMQ worker lifecycle, processor dispatch, TaskRun status sync |

## Request Lifecycle

```
HTTP Request
  └─ correlationId middleware   (assign/propagate x-correlation-id)
  └─ Express Router             (match route)
  └─ ScheduleController         (extract body/params)
  └─ ScheduleService
       ├─ validateScheduleFields (scheduleAt XOR cronExpr)
       ├─ validatePayload        (AJV schema per task type)
       ├─ ScheduleRepository.create → INSERT Task (PENDING)
       └─ queue.add(jobId=taskId, delay/repeat)
  └─ HTTP 201 response

BullMQ fires job at scheduled time
  └─ WorkerManager processor
       ├─ INSERT TaskRun (RUNNING)
       ├─ UPDATE Task status → RUNNING / RETRYING
       ├─ BaseProcessor.run() → Promise.race(execute, timeout)
       │    └─ FileReadProcessor / FileImportProcessor / FormFillProcessor / EmailProcessor
       ├─ UPDATE TaskRun → SUCCESS + result JSON
       └─ UPDATE Task → SUCCESS
       On failure:
       └─ UPDATE TaskRun → FAILED + errorMessage
       └─ BullMQ retries with exponential backoff (up to maxRetries)
       └─ After all retries exhausted → Task stays FAILED
```

## Key Design Decisions

| Decision | Choice | Reason |
|---|---|---|
| HTTP framework | Express v4 | Widely familiar, large ecosystem, straightforward middleware chain |
| Scheduler | BullMQ + Redis | Native retry, cron repeats, idempotency via jobId, cancel/pause |
| Database | MongoDB + Mongoose | Flexible document model, native JSON payload storage, no migrations |
| Payload validation | AJV (per task type) | Fast JSON Schema validation; each task type has its own schema |
| Async errors | `express-async-errors` | Patches Express router to propagate thrown errors to error handler |
| Idempotency | Unique sparse index on `Task.idempotencyKey` | MongoDB enforces uniqueness at write time; BullMQ `jobId` is a second net |
| Retry | BullMQ `attempts` + exponential backoff | Built-in, no manual scheduling needed |
| Timeout | `Promise.race` in `BaseProcessor` | Clean separation — timeout is a cross-cutting concern in the base class |
| Correlation ID | Express middleware → job data → TaskRun | Full trace from HTTP request through worker execution |
| Source of truth | MongoDB (not Redis) | Task status is always read from DB; survives Redis restarts |

## MongoDB Schema

**`tasks` collection**

| Field | Type | Notes |
|---|---|---|
| `_id` | String (UUID) | Primary key |
| `name` | String | |
| `type` | String (enum) | FILE_READ · FILE_IMPORT · FORM_FILL · EMAIL |
| `payload` | Mixed | Validated by AJV against per-type schema |
| `status` | String (enum) | PENDING → RUNNING → SUCCESS / FAILED / RETRYING |
| `scheduleAt` | Date? | One-time run timestamp |
| `cronExpr` | String? | Recurring schedule (5-field cron) |
| `idempotencyKey` | String? | Unique sparse index — enforces push deduplication |
| `maxRetries` | Number | Default 3 |
| `retryCount` | Number | Incremented by worker |
| `retryDelay` | Number (ms) | Base delay for exponential backoff |
| `timeoutMs` | Number (ms) | Per-processor timeout |
| `bullJobId` | String? | BullMQ job ID for cancellation |
| `cancelledAt` | Date? | Set on cancel |
| `pausedAt` | Date? | Set on pause |

**`taskruns` collection** — one document per execution attempt

| Field | Type | Notes |
|---|---|---|
| `_id` | String (UUID) | |
| `taskId` | String | Reference to tasks._id |
| `status` | String (enum) | RUNNING → SUCCESS / FAILED |
| `attempt` | Number | 1-based |
| `correlationId` | String | Propagated from the originating HTTP request |
| `startedAt` | Date | |
| `finishedAt` | Date? | |
| `durationMs` | Number? | |
| `result` | Mixed? | Processor output on success |
| `errorMessage` | String? | On failure |
| `errorStack` | String? | On failure |

## Infrastructure (Docker Compose)

| Service | Image | Port | Purpose |
|---|---|---|---|
| `app` | Node.js 20 Alpine | 3000 | Express API + BullMQ worker |
| `db` | mongo:7 | 27017 | Task/Run document storage |
| `redis` | redis:7-alpine | 6379 | BullMQ job queue |
| `mailpit` | axllent/mailpit | 1026 / 8025 | SMTP catch-all for local email testing |
| `redis-commander` | (debug profile only) | 8081 | Redis queue inspector |
