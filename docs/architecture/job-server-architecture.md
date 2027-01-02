# Job server

The job server runs work that takes longer than a request, such as finding
locations for every address in a dataset. It is `@avandar/job-server` in
`apps/job-server`: a Node 22 Fastify app that claims one job at a time from
Postgres, runs it with the handler for its type, and records how it ended.

## The queue lives in Postgres

| Object | What it is |
| --- | --- |
| `background_jobs` | One row per job: type, dataset, status, progress, result counts, error code, attempts, heartbeat. Current workspace members read jobs they created in that workspace (counts-only metadata, including dataset-less jobs and jobs whose dataset they cannot see, never payloads) and jobs in that workspace on datasets they can read (`util__auth_user_may_select_dataset`). Offboarded users removed from `workspace_memberships` read zero rows, even for jobs they previously created. Nobody writes `background_jobs` directly. |
| `background_jobs__payloads` | The job's input (`payload`) and saved progress (`state`). Service role only: RLS is on with no policy and no `authenticated` grant. Deleted when the job finishes, is given up, or is cancelled. |
| `background_jobs__claims` | Private active claim fencing token (`claim_id`) for a running job. Service role only: RLS is on with no policy and no `authenticated` grant. Rotated on every claim and deleted on release, finish, give-up, or cancellation. |
| `background_jobs__claim_next()` | Claims the oldest queued job, or a running job whose heartbeat is older than 2 minutes with fewer than 3 attempts, with `FOR UPDATE SKIP LOCKED`. Counts an attempt, writes a fresh private `claim_id` to `background_jobs__claims`, and returns `(job, payload, state, claim_id)`. A stalled job at 3 attempts is failed with `gave_up` and its claim and payload are deleted. |
| `background_jobs__heartbeat(p_job_id, p_claim_id, p_progress_current, p_progress_total)` | Locks the job row first and checks `p_claim_id` atomically before updating progress and `heartbeat_at`. Answers false once the job stopped running or the claim token is stale. |
| `background_jobs__save_state(p_job_id, p_claim_id, p_state)` | Locks the job row first and saves the handler's progress state only while the job is running under `p_claim_id`. Stale calls are no-ops. |
| `background_jobs__finish(p_job_id, p_claim_id, p_status, p_result, p_error_code)` | Locks the job row first, deletes the matching claim row and payload, and marks the job `succeeded`, `failed`, or `cancelled`. Stale calls are no-ops. |
| `background_jobs__release(p_job_id, p_claim_id, p_state)` | Locks the job row first, invalidates the matching claim row, saves state, and puts the job back in `queued` without counting the attempt. Stale calls are no-ops. |
| `rpc_background_jobs__cancel(p_job_id)` | User-callable (`authenticated`). Current workspace members may cancel jobs they created in that workspace (including dataset-less jobs) or jobs in that workspace whose dataset they can both see (`util__auth_user_may_select_dataset`) and edit (`util__auth_user_can_access_resource('dataset', dataset_id, 'editor')`). Cancelling a queued or running job marks it `cancelled` and deletes its claim and payload; cancelling an already finished job does nothing. Unauthorized or missing jobs raise hint `cancel_not_allowed` identically without altering job status, state, or payload. |
| `rpc_background_jobs__start_geocode_dataset(p_dataset_id, p_chains, p_expected_binding)` | User-callable (`authenticated`). Dataset editors enqueue one `geocode_dataset` job after locking permissions, location settings, input columns, and monthly quota. See `docs/architecture/geocoding-architecture.md` for snapshot fields and refusal precedence. |

All queue functions except `rpc_background_jobs__cancel` and
`rpc_background_jobs__start_geocode_dataset` are service role only. Every
service write checks running status and `p_claim_id` atomically after locking
the job row `FOR UPDATE`, so a stale worker can never overwrite a replacement
claimant's progress, status, state, or payload even when an attempt number
repeats after a release. The `claim_id` stays private to Postgres,
`createSupabaseJobStore`, and `runClaimedJob`: it is never logged or exposed
to handlers, clients, or `BackgroundJob`.

Job statuses (`background_jobs__status`) are `queued`, `running`, `succeeded`,
`failed`, and `cancelled`. A job's `result` holds counts only, never row data.
The model is `BackgroundJob` in
`shared/models/jobs/BackgroundJob/BackgroundJob.ts`.

## How a job runs

1. Something queues a job: a `security definer` RPC inserts the job row and
   its payload row in one transaction.
2. The app calls the signed-in edge route `POST /jobs/wake`
   (`supabase/functions/jobs/serveJobs.ts`,
   `supabase/functions/jobs/JobsRoutes/JobsRoutes.ts`,
   `supabase/functions/jobs/wakeJobServer/wakeJobServer.ts`). It trims
   `AVA_JOB_SERVER_URL` and `AVA_JOB_SERVER_SECRET` and answers `503` when
   either is missing, blank, or when the trimmed secret is shorter than 16
   characters. Otherwise it forwards `POST /wake` to the job server with
   `Authorization: Bearer <AVA_JOB_SERVER_SECRET>`, `redirect: "manual"`, and
   a 10-second timeout, answering `204` on success and `502` on redirect,
   refusal, invalid/credentialed/non-HTTP(S) URL, or network/timeout error.
   `APIClient.post({ route: "jobs/wake" })` returns `null` on success on both
   web and desktop.
3. The server exposes `GET /healthz` and `POST /wake`
   (`apps/job-server/src/createJobServer/createJobServer.ts`). It verifies the
   bearer token in constant time and calls `workLoop.wake()`. While active,
   `POST /wake` synchronously suspends the idle exit timer, starts draining (or
   records a pending wake so the loop drains once more when the current drain
   finishes), and answers `202` at once. Once shutdown has started, `POST /wake`
   answers `503` without starting work or timers.
4. `createSupabaseJobStore`
   (`apps/job-server/src/jobStore/createSupabaseJobStore/createSupabaseJobStore.ts`) bounds
   `claimNext` with a 5-second timeout (`JOB_STORE_CLAIM_TIMEOUT_MS`) and
   other RPCs with a 10-second timeout (`JOB_STORE_RPC_TIMEOUT_MS`),
   propagates caller abort signals, and drops Postgres messages and details
   when mapping errors.
   If `parseClaimedJobRows`
   (`apps/job-server/src/jobStore/parseClaimedJobRows/parseClaimedJobRows.ts`)
   encounters an unknown job type or malformed row that still carries trusted
   `(jobId, claimId)` UUIDs, it returns an `unparseable` result so the loop
   immediately finishes it as `unsupported_job_type` or `invalid_payload` under
   its claim and continues draining.
5. For runnable claims, the loop
   (`apps/job-server/src/workLoop/createWorkLoop/createWorkLoop.ts`) delegates
   to `runClaimedJob`
   (`apps/job-server/src/workLoop/runClaimedJob/runClaimedJob.ts`) and
   `createRunningJobTracker`
   (`apps/job-server/src/workLoop/createRunningJobTracker.ts`):
   - Periodic heartbeats run every 15 seconds (`HEARTBEAT_INTERVAL_MS`),
     serialized with handler `reportProgress` calls.
   - A 35-minute inactivity timer (`HANDLER_INACTIVITY_TIMEOUT_MS`) runs per
     job. Only a successful `reportProgress` or `saveState` write resets it,
     even when progress counts are unchanged. Automatic periodic heartbeats and
     failed or still-pending writes never reset it. There is no total runtime
     cap while a handler continues reporting progress or saving state.
   - Checkpoint writes (`saveState`) are serialized in FIFO call order. Each
     state is cloned once at submission so caller mutations cannot alter it,
     and retained immediately as the latest intended snapshot so an ambiguous
     commit-then-reject during shutdown releases that snapshot under the same
     `claim_id` instead of rolling back.
   - A per-run `AbortSignal` (`context.shutdownSignal`) aborts promptly on
     server shutdown, cancellation or lost claim ownership (any heartbeat
     returning `false`, or a claim-scoped store call invoking
     `RunningJobTracker.markOwnershipLost()`), or handler inactivity. Pending
     `reportProgress` calls waiting behind a stalled heartbeat unblock
     immediately and return `false`.
   - After `shutdownSignal` aborts, the loop waits at most 5 seconds
     (`UNRESPONSIVE_HANDLER_GRACE_MS`) for cleanup. If a handler never settles,
     the loop stops timers and heartbeats, ignores late callbacks, outcomes,
     and rejections, settles according to the abort cause, and moves directly
     to the next queued job.
   - Claim-fenced `finish` and `release` writes retry transient failures up to
     3 attempts (`FINISH_MAX_ATTEMPTS`) with short exponential backoff starting
     at 250 ms (`FINISH_RETRY_BASE_DELAY_MS`) within a 15-second settlement
     budget (`SETTLEMENT_TIMEOUT_MS`).

How a run ends:

| What happened | Result |
| --- | --- |
| Unparseable claim with trusted IDs | failed, `unsupported_job_type` or `invalid_payload` |
| No handler for the job's type | failed, `unsupported_job_type` |
| Payload or state does not parse | failed, `invalid_payload` |
| Any heartbeat answered false (cancelled or claim reclaimed) | authoritative DB state left alone: neither `finish` nor `release` is called |
| Handler timed out for inactivity on attempt 3 | failed, `gave_up` |
| Handler timed out for inactivity earlier | left running with heartbeats stopped; reclaimed after 2 minutes |
| Shutdown while handler returned a non-cancelled outcome | finished with that outcome |
| Shutdown while handler threw, cancelled on shutdown abort, or exceeded cleanup grace | released to `queued` with its latest intended state under the same claim without counting an attempt |
| Handler threw on its third attempt | failed, `gave_up` |
| Handler threw earlier | left running with heartbeats stopped; reclaimed after 2 minutes |
| Handler returned an outcome | finished with that outcome |

The loop keeps claiming until the queue is empty, then polls every 30 seconds
(`IDLE_POLL_INTERVAL_MS` in
`apps/job-server/src/workLoop/workLoop.constants.ts`). A claim also takes
stalled jobs (heartbeat older than 2 minutes, up to `MAX_JOB_ATTEMPTS = 3`),
so the server recovers them on startup, on every wake, and on every poll. If
the server is down when a job stalls, the job waits until the next wake starts
the server.

## Stopping

`createJobServerRuntime`
(`apps/job-server/src/createJobServerRuntime/createJobServerRuntime.ts`) wires
the HTTP server, work loop, idle exit timer, and coalesced shutdown for
`apps/job-server/src/startJobServer.ts`.

- **Idle.** After `JOB_SERVER_IDLE_EXIT_MS` (default `300000` ms, 5 minutes)
  with no accepted wake or claimed job, `createIdleExitTimer`
  (`apps/job-server/src/createIdleExitTimer/createIdleExitTimer.ts`) triggers
  shutdown and the server exits with code `0`. Ordinary 30-second empty polls
  preserve the original idle deadline; accepted `POST /wake` requests suspend
  the timer immediately (even during an in-flight empty poll or pending claim)
  and re-arm it only after the drain confirms the queue is empty. On Fly, exit
  code `0` leaves the machine stopped until the next request starts it again.
- **SIGTERM or SIGINT.** Both signals coalesce into one shutdown. Shutdown
  cancels the idle timer immediately, marks the work loop as shutting down
  synchronously (so `POST /wake` immediately answers `503`, no new `claimNext`
  calls start, and any running job aborts), and closes the HTTP server
  concurrently while the active work settles. An already in-flight `claimNext`
  is not aborted by shutdown: it runs under its own 5-second deadline
  (`CLAIM_NEXT_TIMEOUT_MS`), releases any returned claimed job (or finishes an
  unparseable claim) under its `claim_id` without invoking `prepare` or the
  handler, and exits with code `1` without calling `release` if the claim
  fails or times out. Clean shutdown exits with code `0`; a failed or timed-out
  in-flight claim, failed shutdown settlement, HTTP close failure, or
  exceeding the 25-second `FORCED_EXIT_MS` deadline exits with code `1`,
  leaving any unsettled job to be reclaimed once its heartbeat goes stale.

## Registered handlers

### `geocode_dataset`

`createGeocodeDatasetJobHandler`
(`apps/job-server/src/jobHandlers/geocodeDataset/createGeocodeDatasetJobHandler/createGeocodeDatasetJobHandler.ts`)
is registered in `JOB_HANDLER_FACTORIES`
(`apps/job-server/src/jobHandlers/jobHandlers.ts`). It locates missing
dataset addresses across fallback levels `0 -> 1 -> 2` using the service
submission ledger documented in
`docs/architecture/geocoding-architecture.md`.

- **Claim-scoped store capability:** For `geocode_dataset` runs,
  `runClaimedJob` calls `JobStore.bindGeocodeRun`
  (`apps/job-server/src/jobStore/createSupabaseJobStore/createSupabaseJobStore.ts`
  and `createSupabaseGeocodeDatasetStore.ts`) and passes the resulting
  `GeocodeDatasetStore` as `context.geocodeStore`. The `claimId` remains
  private to Postgres, `createSupabaseJobStore`, and `runClaimedJob`, never
  appearing on `context` or in logs. `bindGeocodeRun` receives
  `RunningJobTracker.markOwnershipLost()` as `onLost`, so any scoped RPC
  returning `lost` immediately latches ownership loss, stops timers, and
  aborts `shutdownSignal` so neither `finish` nor `release` runs.
- **Post-abort receipt observer:** Dispatch uses `submitAuthorizedBatch`
  (`apps/job-server/src/jobHandlers/geocodeDataset/submitAuthorizedBatch/submitAuthorizedBatch.ts`)
  bound to the independent `reconcileGeocodeSubmission` sink
  (`apps/job-server/src/jobStore/createSupabaseJobStore/reconcileGeocodeSubmission.ts`,
  calling `geocoding_submissions__reconcile` outside handler context). The
  observer is armed once per authorized submission before `fetch`; if the
  run aborts while the provider POST is in flight, a verified acceptance or
  certified refusal arriving within the 5-second cleanup grace window
  (`UNRESPONSIVE_HANDLER_GRACE_MS`) is reconciled once without keeping loop
  shutdown open or letting the handler perform compensating actions.
- **Batch polling and signal propagation:** `pollGeocodeBatch`
  (`apps/job-server/src/jobHandlers/geocodeDataset/pollGeocodeBatch/pollGeocodeBatch.ts`)
  polls one accepted provider batch ID with exponential backoff starting at
  `5 s` and doubling to `60 s` (`5 s`, `10 s`, `20 s`, `40 s`, `60 s`,
  repeating at `60 s`) under the single original 30-minute `deadline_at`
  stamped at authorization. Every `fetch`, response body read, sleep, and
  RPC propagates the run abort signal and clamps to remaining deadline
  budget. Each read is fenced by `reportProgress` and `geocodeStore.inspect`
  beforehand and `reportProgress` afterward. A failed or invalid read may
  spend the single durable retry (`claimReadRetry`) only while time remains
  before `deadline_at`.

Public outcomes and error codes for `geocode_dataset`:

| Outcome | Error code or stop reason | Meaning |
| --- | --- | --- |
| `succeeded` | none | All dataset chains are covered; `result` carries `foundCount`, `notFoundCount`, `lookupCount`, and `remainingCount`. |
| `succeeded` | `stoppedReason: "allowance_reached"` | Monthly workspace allowance ran out with remaining first lookups; eligible fallbacks for already-started chains finished and `result` carries confirmed counts. |
| `failed` | `daily_capacity_reached` | Global UTC-day lookup ceiling reached with no room for further eligible work; `result` carries partial counts. |
| `failed` | `provider_unavailable` | Missing `GEOAPIFY_API_KEY`, definite provider refusal, or exhausted/expired batch read; preserves accepted usage and prior writes. |
| `failed` | `geocoding_reconciliation_required` | Unverified dispatch/acceptance or ledger conflict while owned; confirmed counts only and durable hold remains protected. |
| `failed` | `geocoding_settings_changed` | Location settings or input columns changed while owned; never recreates cleared locations. |
| `failed` | `invalid_payload` | Malformed stored payload or state, or payload/job ownership mismatch. |
| `failed` | `geocoding_store_unavailable` | The handler context has no claim-scoped `geocodeStore`, so the run stops before any lookup or location write. |
| `failed` | `gave_up` | Handler threw or timed out for inactivity on its third attempt. |
| `failed` | `unsupported_job_type` | Claimed job type has no registered handler. |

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

`run` receives the job, the parsed payload and state, `reportProgress` (resets
the 35-minute inactivity timer on success; stop on `false`), `saveState`
(serialized in call order; resets the inactivity timer on success), and
`shutdownSignal` (aborted on shutdown, cancellation, lost claim ownership, or
inactivity: call `shutdownSignal.throwIfAborted()` between units of work). Long
runs that wait on external batches must report progress or save state well
within the 35-minute inactivity window. Save state often enough that a restart
repeats little work.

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
names and codes. They never carry a `claimId`, payload, address, secret, URL
path/query string, or raw error message, since messages can repeat stored data.
Fastify runs with `disableRequestLogging: true`, redacts
`req.headers.authorization`, installs safe `req`, `res`, and `err` serializers,
and handles 404, framework-level errors (such as malformed URLs), and request
errors with fixed messages and safe error fields. Use
`describeErrorForLog(error)`
(`apps/job-server/src/logging/describeErrorForLog.ts`) for runtime errors.
Startup errors use `describeStartupError(error)`
(`apps/job-server/src/logging/describeStartupError/describeStartupError.ts`),
which emits variable names only for typed `JobServerEnvError` failures.

## Configuration

Validated once at startup by `readJobServerEnv`
(`apps/job-server/src/readJobServerEnv/readJobServerEnv.ts`). Surrounding
whitespace is stripped before validation and blank values count as missing.

| Variable | Default | Notes |
| --- | --- | --- |
| `PORT` | `8790` | Integer between 1 and 65535. |
| `SUPABASE_URL` | none | Required. Valid URL. |
| `SB_SECRET_KEY` | none | Required. Service-role key: bypasses RLS. |
| `AVA_JOB_SERVER_SECRET` | none | Required, 16 characters or more after trimming. Must match the edge secret of the same name. |
| `JOB_SERVER_IDLE_EXIT_MS` | `300000` | Positive integer in milliseconds up to `MAX_IDLE_EXIT_MS` (`2147483647`). Values below `150000` ms (120 s stale timeout plus 30 s idle poll) can exit before an in-process stale retry, though shorter values remain valid for controlled local overrides. |
| `GEOAPIFY_API_KEY` | none | Optional, trimmed; blank counts as missing. Affects only `geocode_dataset` jobs. |
| `GEOAPIFY_BASE_URL` | `https://api.geoapify.com` | Validated HTTP(S) URL without credentials, query string, or hash. |
| `GEOCODING_DAILY_LOOKUP_CEILING` | `2400` | Positive integer (up to `2147483647`). Global UTC-day lookup ceiling across all workspaces. |

The edge function `jobs` reads `AVA_JOB_SERVER_URL` and
`AVA_JOB_SERVER_SECRET`. The job server holds its own secrets and receives no
Supabase key in a request.

## Progress in the app

The frontend tracks long-running server jobs in memory only, reusing the
floating `JobProgressPanel` with localized user copy ("Finding locations",
never "job", "geocode", "binding", or "provider").

### Auth, transport, and wake contract

Every background job operation (`getById`, `getUnfinishedForCurrentUser`,
`cancel`, `wake`, and `startGeocodeDataset`) requires live online
authentication.

- **`JobSession`**
  (`shared/ServerApiClient/jobs/JobSession/JobSession.ts`) coordinates
  process-wide session readiness (`checking`, `signedOut`, `suspended`,
  `ready`) and non-secret ownership scopes (`WebJobScope` with local
  `generation`, and `DesktopJobScope` with both local `generation` and
  Bun-main `mainGeneration`). Fed synchronously by `useAuth` and `AuthClient`,
  it advances `generation` on every sign-out, explicit sign-in, or account
  change so late replies never cross session boundaries even for the same user
  UUID.
- **`JobTransport`**
  (`shared/ServerApiClient/jobs/JobTransport/JobTransport.ts`) routes all
  desktop job traffic exclusively through Bun-main IPC
  (`BackgroundJobContracts.session` and `BackgroundJobContracts.execute` in
  `shared/platform/ipc/contracts/BackgroundJobContracts.ts`), never exposing
  bearer tokens across IPC and never falling back to renderer REST, SQLite, or
  offline queues. Web traffic uses `JobHttp` with single-flight 401 refresh.
  After a 401 both paths refresh the session and resend the request once,
  except a start, which is never resent
  (`BackgroundJobWire.canResendAfterRejection`). A start whose refresh worked
  answers `session_refreshed`, which leaves `JobSession` ready. A refresh that
  failed answers `session`, which suspends it.
- **`BackgroundJobClient`**
  (`src/clients/jobs/BackgroundJobClient/BackgroundJobClient.ts`) exposes
  `getClientName`, `getById`, `getUnfinishedForCurrentUser`, `cancel`,
  `wake`, and `startGeocodeDataset`, plus `forJobSession(ticket, signal)` for
  pre-captured ticket calls. Errors (`BackgroundJobClientError`,
  `GeocodeStartRefusedError`, `JobUnavailableError`, `JobWakeError`,
  `SessionExpiredError`) carry fixed messages and never include payloads,
  tokens, addresses, URLs, or raw server text.
- **Starting a run.** `startGeocodeDataset({ datasetId, chains, expectedBinding })`
  sends `rpc_background_jobs__start_geocode_dataset` at most once and returns
  the accepted job ID. A web start can wait for the session first, so a caller
  whose agreement can end in that time passes `canSend`. It is asked right
  before the send and, unlike the abort signal, never gives up on a start
  already sent. `createExpectedGeocodeBinding` copies the seven agreed
  settings out of the save's result, keeping the timestamp's original text.
  `getRefusalFromGeocodeChains` refuses an invalid selection as a whole before
  anything is sent, and the desktop main process checks the same limits again.
  `GeocodeStartRefusedError` carries one of the eight known hints and, for
  `allowance_exceeded`, the lookups left. Its ninth kind, `session_refreshed`,
  means the server rejected an old sign-in that has since been refreshed: the
  person is still signed in and can press again. `GeocodeStartRefusedError` is
  the only failure that proves nothing started. After any other error the run
  may exist, so callers look for it among the unfinished jobs and never send
  again on their own. The operation has no query or mutation hook, so no cache
  holds the addresses.
- **Late starts on desktop.** The renderer waits 45 seconds for an IPC answer,
  and one HTTP request may take 15. Bun main sends a start only within 25
  seconds of receiving it, and otherwise answers `network` without sending
  (`NON_RESENDABLE_SEND_DEADLINE_MS` in
  `apps/desktop/main/ipc/registerServerApiHandlers/BackgroundJobHandlers.ts`),
  so nothing is sent after the renderer stops waiting on its own. An explicit
  abort is different: it only stops the renderer listening and never reaches
  Bun main. A start aborted while Bun main refreshes the token can still be
  sent until that deadline, so callers treat an aborted start like any other
  error that leaves the run uncertain. Signing out or switching accounts does
  reach Bun main, which then sends nothing. On the web an abort stops a start
  that has not been sent yet.
- **Wake `204`/`null` vs public `void`, and error status codes.** `POST /jobs/wake`
  returns HTTP `204` on success, `503` when job server edge config is missing
  or invalid, and `502` when forwarding to the job server fails. Low-level
  transport and `APIClient.post({ route: "jobs/wake" })` return `null` on
  `204`, while the public `BackgroundJobClient.wake()` and
  `forJobSession(...).wake()` return `void`. Failed wakes throw `JobWakeError`
  with the numeric HTTP status (`502`, `503`, etc.) when an HTTP response
  arrived, or `status: 0` when transport failed before receiving a response
  (network error, timeout, abort, or malformed reply). On admission blocks
  (offline, missing bridge, stale or unready session), `JobTransport.wake()`
  and `APIClient.post({ route: "jobs/wake" })` throw `JobUnavailableError` with
  no HTTP status, while `BackgroundJobClient` (`getById`,
  `getUnfinishedForCurrentUser`, `cancel`, `wake`, `startGeocodeDataset`, and
  `forJobSession`) maps admission blocks to `BackgroundJobClientError`
  (`kind: "unavailable"` or `"stale"`, also with no HTTP status). Expired auth
  throws `SessionExpiredError`.

### Metadata, RLS, polling, and recovery

Reads select counts-only metadata from `background_jobs` under RLS: current
workspace members read jobs they created in that workspace (even when the
dataset is absent or unreadable) and jobs on datasets they can see, never
payloads or active claim tokens. Offboarded members read zero rows.

- **Single-observer 2 s polling.** `useBackgroundJob`
  (`src/hooks/jobs/useBackgroundJob/useBackgroundJob.ts`) and
  `WatchedBackgroundJobsStore`
  (`src/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore.ts`)
  elect one mounted subscriber per `(scope, jobId)` to poll `getById` every
  2 seconds (`BACKGROUND_JOB_POLL_INTERVAL_MS = 2_000`) while the job is
  `queued` or `running`, stopping on terminal status, missing row, or 403
  refusal.
- **Strict one-minute staleness, 30 s cooldown, and recovery beyond two
  minutes.** `BackgroundJobPolling`
  (`src/lib/jobs/BackgroundJobPolling/BackgroundJobPolling.ts`) wakes the
  server after a confirmed active read when the job is `queued` or when a
  `running` job's heartbeat is strictly older than 60 seconds
  (`now - heartbeatMs > 60_000`, `BACKGROUND_JOB_STALE_HEARTBEAT_MS = 60_000`,
  or missing). `WatchedBackgroundJobsStore.reserveWake` enforces single-flight
  suppression and a 30-second per-run cooldown
  (`BACKGROUND_JOB_WAKE_COOLDOWN_MS = 30_000`) verified against the active read
  lease, and skips wakes while cancellation is pending. Continuing wakes on the
  30-second cooldown past the server's 2-minute reclaim threshold restarts a
  stopped server so stalled runs are reclaimed up to `MAX_JOB_ATTEMPTS = 3`.
- **Shell reattachment.** `BackgroundJobsReattacher`
  (`src/components/BackgroundJobsReattacher/BackgroundJobsReattacher.tsx`)
  mounts once beside `JobProgressPanel` in `AppShellContent` outside routed
  children (including the workspace-less shell). It starts one coalesced
  `getUnfinishedForCurrentUser` list per ready mount or recovery (coalesced
  across StrictMode replay with microtask orphan abort and one bounded 30 s
  retry on transient failure while ready, stopping after success with no list
  interval). The list validates creator ownership and active status, calls
  `WatchedBackgroundJobsStore.follow` only (never seeding the panel or waking
  from list data), and mounts one `BackgroundJobWatcher` keyed by `(scope, id)`
  for each active watch so runs continue polling after views close. Explicit
  viewer watches survive creator-only list omissions until a fresh `getById`
  read settles or retires them.

### Scoped ownership, outcomes, and cancellation

- **No persistence and synchronous scope cleanup.** Background job queries use
  `BackgroundJobKeys` (`["BackgroundJobClient", scope, ...]`) with
  `meta: { persist: false }`, `staleTime: 0`, `retry: false`, no previous
  placeholder, and no automatic focus or reconnect refetches so job data never
  dehydrates to IndexedDB. `useBackgroundJobLifecycle`
  (`src/hooks/jobs/useBackgroundJobLifecycle/useBackgroundJobLifecycle.ts`)
  mounts once in `src/main.tsx` before `useAuth` starts root session lookup so
  cleanup runs even when no shell is mounted. On any retiring scope (sign-out,
  auth transition, user change, generation or `mainGeneration` change), it
  synchronously revokes leases, clears owned active and terminal entries from
  `JobProgressStore` (preserving unrelated local jobs), cancels and removes
  only that scope's query prefix, and removes matching pending or completed job
  mutations from `MutationCache` without clearing the entire `QueryClient`.
- **Suspension.** When `JobSession` is merely `suspended` for the same owner,
  confirmed snapshots and wake cooldown are retained, pending reads are
  cancelled, active cancel controls are disabled with pause feedback, no
  retained row may authorize a send, and every existing active watch is re-read
  once authentication recovers.
- **Outcomes, cancellation, and dataset refresh.**
  `BackgroundJobProgressMirror` projects confirmed reads into one owned
  `JobProgressStore` entry per `(scope, jobId)` using structured
  `BackgroundJobProgressCopy` translated reactively by
  `useBackgroundJobProgressText` (progress counts, allowance stops, cancelled
  summaries, known failure codes, and fallback). First-seen terminal rows are
  suppressed from creating cards, and dismissed terminal cards stay dismissed
  against late replies. `useCancelBackgroundJob` reserves a fenced
  `CancelLease`, invokes `rpc_background_jobs__cancel`, and reconciles against
  a fresh `getById` read. On web, only cancellation holds automatic app
  reloads. The 45-second deadline covers session checks and the request.
  Aborting releases the hold even if a session check never returns, and a
  late check cannot send the request. On retryable cancellation failures
  (`transient` or `unavailable`), the panel shows `cancelFailed` immediately
  while withholding retry until a fresh `getById` read confirms the run is
  still active, whereas
  `cancelled` and `refused` (`cancel_not_allowed`) outcomes wait for the fresh
  `getById` reconciliation so missing or denied rows disappear silently.
- **Refresh after a run.** The first confirmed read that shows a run with a
  `datasetId` as finished, whether or not it was seen running, calls
  `refreshLocatedDataset`. It marks the dataset's found locations, location
  settings, columns, and own record stale, along with every row query, the
  workspace's maps, and the lookups left. It then asks the server whether this
  person can still read the dataset, and re-reads what is on screen. A read
  already in flight is marked stale again once it answers, so a refresh that
  fails leaves nothing old marked fresh. Everyone who passes the same run and
  session shares one refresh, and a failed one can be tried again. Once it has
  succeeded, a later caller only has their access to the dataset checked again.
  `FindLocationsRunWatcher` joins that refresh and reports the run only once it
  succeeds. On the desktop only the stale marks are set and the refresh fails,
  because the desktop reads its own copy of these records and cannot update it
  on request.
- **Fixture limits.** The app-side tests exercise the client, `JobSession`,
  `JobTransport`, Bun-main IPC handlers, stores, hooks, panel, lifecycle, and
  reattacher against controlled HTTP/IPC doubles and synthetic metadata
  fixtures. The `geocode_dataset` handler is registered, but nothing in the app
  queues a run yet, so end-to-end verification against a live server run, real
  database retention across cancel, live heartbeat reclaim beyond 2 minutes,
  real Electrobun shell connectivity, and post-run desktop mirror freshness
  remains pending.

## Running it locally

From the repository root, with the values `ava supabase status` prints:

```bash
SUPABASE_URL=<API URL> SB_SECRET_KEY=<secret key> AVA_JOB_SERVER_SECRET=<16+ characters> pnpm --filter @avandar/job-server dev
```

`dev` reloads on file changes. `start` runs without watching, so the idle exit
ends the process. Tests: `pnpm test:job-server`. Database tests:
`supabase/tests/database/background_jobs/` and
`supabase/tests/database/permissions/rls_background_jobs.test.sql`.
