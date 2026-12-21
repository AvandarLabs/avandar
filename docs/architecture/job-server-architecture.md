# Job server

The job server runs work that takes longer than a request, such as finding
locations for every address in a dataset. It is `@avandar/job-server` in
`apps/job-server`: a Node 22 Fastify app that claims one job at a time from
Postgres, runs it with the handler for its type, and records how it ended.

## The queue lives in Postgres

| Object | What it is |
| --- | --- |
| `background_jobs` | One row per job: type, dataset, status, progress, result counts, error code, attempts, heartbeat. Current workspace members read jobs they created in that workspace (counts-only metadata, including dataset-less jobs and jobs whose dataset they cannot see, never payloads) and jobs in that workspace on datasets they can read (`util__auth_user_may_select_dataset`). Offboarded users removed from `workspace_memberships` read zero rows, even for jobs they previously created. Nobody writes `background_jobs` directly. |
| `background_jobs__payloads` | The job's input (`payload`) and saved progress (`state`). Service role only: RLS is on with no policy and no `authenticated` grant. Deleted when the job finishes or is cancelled. |
| `background_jobs__claim_next()` | Claims the oldest queued job, or a running job whose heartbeat is older than 2 minutes with fewer than 3 attempts, with `FOR UPDATE SKIP LOCKED`. Counts an attempt. A stalled job at 3 attempts is failed with `gave_up` and its payload is deleted. |
| `background_jobs__heartbeat(p_job_id, p_progress_current, p_progress_total)` | Writes progress and the heartbeat. Answers false once the job is not running, which is how the server learns of a cancel. |
| `background_jobs__save_state(p_job_id, p_state)` | Saves the handler's progress state while the job is running. |
| `background_jobs__finish(p_job_id, p_status, p_result, p_error_code)` | Finishes a running job and deletes its payload. |
| `background_jobs__release(p_job_id, p_state)` | Puts a running job back in the queue on shutdown, saving its state and not counting the attempt. |
| `rpc_background_jobs__cancel(p_job_id)` | The only user-callable function. Current workspace members may cancel jobs they created in that workspace (including dataset-less jobs) or jobs in that workspace whose dataset they can both see (`util__auth_user_may_select_dataset`) and edit (`util__auth_user_can_access_resource('dataset', dataset_id, 'editor')`). Cancelling a queued or running job marks it `cancelled` and deletes its payload; cancelling an already finished job does nothing. Unauthorized or missing jobs raise hint `cancel_not_allowed` identically without altering job status, state, or payload. |

All functions except `rpc_background_jobs__cancel` are service role only. Job
statuses (`background_jobs__status`) are `queued`, `running`, `succeeded`,
`failed`, and `cancelled`. A job's `result` holds counts only, never row data.
The model is `BackgroundJob` in
`shared/models/jobs/BackgroundJob/BackgroundJob.ts`.

## How a job runs

1. Something queues a job: a `security definer` RPC inserts the job row and
   its payload row in one transaction.
2. The app calls the signed-in edge route `POST /jobs/wake`
   (`supabase/functions/jobs/JobsRoutes.ts`,
   `supabase/functions/jobs/wakeJobServer/wakeJobServer.ts`). It answers `503`
   when `AVA_JOB_SERVER_URL` or `AVA_JOB_SERVER_SECRET` is unset or blank.
   Otherwise it forwards `POST /wake` to the job server with
   `Authorization: Bearer <AVA_JOB_SERVER_SECRET>`, `redirect: "manual"`, and
   a 10-second timeout, answering `204` on success and `502` on redirect,
   refusal, invalid/credentialed/non-HTTP(S) URL, or network/timeout error.
3. The server exposes `GET /healthz` and `POST /wake`
   (`apps/job-server/src/createJobServer/createJobServer.ts`). It verifies the
   bearer token in constant time, answers `POST /wake` with `202` at once, and
   starts its work loop unless it is already running (or records a pending
   wake so the loop drains once more when the current drain finishes).
4. The loop (`apps/job-server/src/workLoop/createWorkLoop/createWorkLoop.ts`)
   claims a job, parses its payload and state with the handler, and runs it
   (`apps/job-server/src/workLoop/runClaimedJob/runClaimedJob.ts`). While it
   runs, a heartbeat is written every 15 seconds (`HEARTBEAT_INTERVAL_MS`) and
   on every progress report.
5. The handler returns an outcome and the loop finishes the job with it.

How a run ends:

| What happened | Result |
| --- | --- |
| No handler for the job's type | failed, `unsupported_job_type` |
| Payload or state does not parse | failed, `invalid_payload` |
| A heartbeat answered false | cancelled, whatever the handler returned |
| Handler returned an outcome | that outcome |
| Handler threw during shutdown | released to the queue with its saved state |
| Handler threw on its third attempt | failed, `gave_up` |
| Handler threw earlier | left running; the heartbeat goes stale and a claim retries it after 2 minutes |

The loop keeps claiming until the queue is empty, then polls every 30 seconds
(`IDLE_POLL_INTERVAL_MS` in
`apps/job-server/src/workLoop/workLoop.constants.ts`). A claim also takes
stalled jobs (heartbeat older than 2 minutes, up to `MAX_JOB_ATTEMPTS = 3`),
so the server recovers them on startup, on every wake, and on every poll. If
the server is down when a job stalls, the job waits until the next wake starts
the server.

## Stopping

- **Idle.** After `JOB_SERVER_IDLE_EXIT_MS` (default `300000` ms, 5 minutes)
  with nothing claimed, `createIdleExitTimer`
  (`apps/job-server/src/createIdleExitTimer/createIdleExitTimer.ts`) triggers
  shutdown and the server exits with code `0`. On Fly that leaves the machine
  stopped, and Fly Proxy starts it again on the next request.
- **SIGTERM or SIGINT.** Both signals coalesce into a single shutdown
  (`apps/job-server/src/index.ts`). The server stops claiming, aborts the
  running handler's `shutdownSignal`, and closes the HTTP server concurrently
  while draining. A handler that throws on abort is released back to the queue
  with its latest saved state. The process exits with code `0` on clean
  shutdown, or code `1` if shutdown fails or exceeds 25 seconds
  (`FORCED_EXIT_MS`), leaving the job to be retried once its heartbeat goes
  stale.

## Writing a handler

A handler implements `JobHandler<Payload, State>` from
`apps/job-server/src/jobHandlers/JobHandler.types.ts`:

```ts
export type JobHandler<Payload, State> = {
  jobType: BackgroundJob.T["jobType"];
  parsePayload: (raw: unknown) => Payload;
  parseState: (raw: unknown) => State;
  run: (
    context: JobHandlerContext<Payload, State>,
  ) => Promise<JobHandlerOutcome>;
};
```

`run` receives the job, the parsed payload and state, `reportProgress` (false
means the job was cancelled: stop and return `{ status: "cancelled" }`),
`saveState`, and `shutdownSignal` (call `shutdownSignal.throwIfAborted()`
between units of work). Save state often enough that a restart repeats little
work.

To register one, export a `JobHandlerFactory` that returns
`registerJobHandler(handler)`
(`apps/job-server/src/jobHandlers/registerJobHandler/registerJobHandler.ts`),
and add the factory to `JOB_HANDLER_FACTORIES` in
`apps/job-server/src/jobHandlers/jobHandlers.ts`. Startup calls each factory
once with the environment, a service-role Supabase client, and the logger. Two
handlers for one type stop startup. Adding a job type also needs a value in
the `background_jobs__type` enum.

## Logging

Log lines carry ids, job types, statuses, attempt counts, durations, and error
names and codes. They never carry a payload, an address, a key, or an error
message, since messages can repeat row data. Use `describeErrorForLog(error)`
(`apps/job-server/src/logging/describeErrorForLog.ts`) for errors. Fastify
redacts `req.headers.authorization`.

## Configuration

Validated once at startup by `readJobServerEnv`
(`apps/job-server/src/readJobServerEnv/readJobServerEnv.ts`). Blank values
count as missing.

| Variable | Default | Notes |
| --- | --- | --- |
| `PORT` | `8790` | Integer between 1 and 65535. |
| `SUPABASE_URL` | none | Required. Valid URL. |
| `SB_SECRET_KEY` | none | Required. Service-role key: bypasses RLS. |
| `AVA_JOB_SERVER_SECRET` | none | Required, 16 characters or more. Must match the edge secret of the same name. |
| `JOB_SERVER_IDLE_EXIT_MS` | `300000` | Positive integer in milliseconds (5 minutes). |

The edge function `jobs` reads `AVA_JOB_SERVER_URL` and
`AVA_JOB_SERVER_SECRET`. The job server holds its own secrets and receives no
Supabase key in a request.

## Running it locally

From the repository root, with the values `ava supabase status` prints:

```bash
SUPABASE_URL=<API URL> SB_SECRET_KEY=<secret key> AVA_JOB_SERVER_SECRET=<16+ characters> pnpm --filter @avandar/job-server dev
```

`dev` reloads on file changes. `start` runs without watching, so the idle exit
ends the process. Tests: `pnpm test:job-server`. Database tests:
`supabase/tests/database/background_jobs/` and
`supabase/tests/database/permissions/rls_background_jobs.test.sql`.
