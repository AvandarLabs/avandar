# Job server on Fly: runbook

How a human operator creates, configures, deploys, verifies, and operates the
job server (`@avandar/job-server` in `apps/job-server`) on Fly.io. For the
queue schema, work loop, and handler contract, see
[job-server-architecture.md](job-server-architecture.md).

**Human-only execution, staging first.** A human runs every live Fly and
Supabase command in this runbook: deploy and verify `staging` end-to-end first,
then repeat for `production`. **No local check (bundle, Docker image build, or
deploy script test) satisfies live acceptance.**

**Segregated environments.** `staging` and `production` run as separate Fly
apps in `iad`, configured from separate gitignored files
(`.env.job-server.staging` and `.env.job-server.production`). Each environment
must have its own `SUPABASE_URL`, `SB_SECRET_KEY`, and freshly generated
`AVA_JOB_SERVER_SECRET`: never share credentials or secrets across
environments. No deployment's Fly details or secrets live in this repository.

**Safe before edge wiring.** Until `AVA_JOB_SERVER_URL` and
`AVA_JOB_SERVER_SECRET` (at least 16 characters after trimming) are set on an
environment's Supabase project, `POST /functions/v1/jobs/wake` answers `503`
and nothing else changes.

## The machine and lifecycle mechanics

`apps/job-server/deploy/fly.toml.template` configures a single scale-to-zero
machine per environment (`pnpm deploy:job-server <environment>` passes
`--ha=false`).

| Setting | Value | Why |
| --- | --- | --- |
| Region | `iad` | Same US East region as staging and production Supabase (`us-east-1`). |
| Machine | `shared-cpu-1x`, `512mb` | Lightweight Node 22 process claiming one job at a time. |
| Machines | `1` (`--ha=false`) | Single worker machine per environment, scaling between 0 and 1. |
| HTTP service | Port `8790`, `force_https = true` | Exposes `GET /healthz` and `POST /wake` over HTTPS only. |
| Health check | `GET /healthz`, interval `15s`, timeout `2s`, grace `10s` | Answers `200` `{"status":"ok"}`. |
| Autostop / autostart | `auto_stop_machines = "off"`, `auto_start_machines = true`, `min_machines_running = 0` | Fly Proxy never stops the machine mid-job; instead, the process exits `0` when idle, and Fly Proxy boots it on incoming `POST /wake`. |
| Restart policy | `[[restart]]` `policy = "on-failure"`, `retries = 10`, `processes = ["app"]` | Clean idle exits (`0`) keep the machine stopped; crashes (`!= 0`) restart automatically up to 10 times. |
| Stop signal & timeout | `kill_signal = "SIGTERM"`, `kill_timeout = "30s"` | Overrides Fly's defaults (`SIGINT`, `5s`; shared-CPU max is `300s`), giving the server 30 seconds before `SIGKILL`. |

### Timing contracts

| Constant / setting | Value | Source | Role |
| --- | --- | --- | --- |
| `JOB_SERVER_IDLE_EXIT_MS` | `300000` (300 s / 5 min) | `apps/job-server/src/readJobServerEnv/readJobServerEnv.ts` | Idle duration with no accepted wake or claimed job before clean exit (`0`). |
| `FORCED_EXIT_MS` | `25_000` (25 s) | `apps/job-server/src/createJobServerRuntime/createJobServerRuntime.ts` | Hard shutdown ceiling inside Fly's 30 s `kill_timeout`; exits `1` if exceeded. |
| `CLAIM_NEXT_TIMEOUT_MS` | `5_000` (5 s) | `apps/job-server/src/workLoop/workLoop.constants.ts` | Maximum wait for an in-flight `claimNext` RPC (including during shutdown). |
| `UNRESPONSIVE_HANDLER_GRACE_MS` | `5_000` (5 s) | `apps/job-server/src/workLoop/workLoop.constants.ts` | Cleanup grace after `shutdownSignal` aborts before the loop stops waiting on a handler. |
| `SETTLEMENT_TIMEOUT_MS` | `15_000` (15 s) | `apps/job-server/src/workLoop/workLoop.constants.ts` | Total budget for claim-fenced `finish`/`release` writes (up to 3 attempts, 250 ms base exponential backoff). |
| `WAKE_TIMEOUT_MS` | `10_000` (10 s) | `supabase/functions/jobs/wakeJobServer/wakeJobServer.ts` | Edge-to-job-server `POST /wake` timeout, covering cold start of a stopped Fly machine. |

### Edge wake route behavior

`supabase/functions/jobs/serveJobs.ts` and
`supabase/functions/jobs/wakeJobServer/wakeJobServer.ts` serve signed-in
`POST /functions/v1/jobs/wake` requests:

- Answers `503` when `AVA_JOB_SERVER_URL` is missing/blank or
  `AVA_JOB_SERVER_SECRET` is missing/blank or shorter than 16 trimmed
  characters.
- Answers `502` when the configured URL is invalid, credentialed, or not
  HTTP(S), or when the upstream request redirects (`redirect: "manual"`),
  refuses, returns a non-2xx status, or exceeds the 10-second timeout.
- Upstream `POST /wake` verifies the bearer token in constant time and answers
  `202` `{"status":"accepted"}` (`503` once shutdown starts, `401` when
  unauthorized). The edge function maps `202` to an empty `204`.

## Before you start

- `flyctl` installed (`brew install flyctl`, or see `fly.io/docs/flyctl/install`).
- `supabase` CLI installed and authenticated for the target project ref.
- A Fly account in the organization that owns the staging and production apps.
- Access to the target environment's Supabase project URL and `SB_SECRET_KEY`
  (service-role key), plus a password manager for storing generated secrets.

## Steps per environment

Run steps 1 through 8 for `staging` first. Only after live staging acceptance
passes (including step 8), run step 9 to repeat steps 2 through 8 for
`production`.

1. **Sign in to Fly** and confirm your organization's slug.

   ```bash
   fly auth login
   fly orgs list
   ```

2. **Create and load the deploy env file.** Copy
   `.env.job-server.deploy.example` to `.env.job-server.<environment>`
   (`staging` or `production`, both gitignored).

   ```bash
   ENVIRONMENT=staging   # or production
   cp .env.job-server.deploy.example ".env.job-server.${ENVIRONMENT}"
   ```

   Set `FLY_APP_NAME` to a distinct app name for this environment. Keep
   `FLY_PRIMARY_REGION=iad`, `FLY_VM_SIZE=shared-cpu-1x`,
   `FLY_VM_MEMORY=512mb`, and `JOB_SERVER_IDLE_EXIT_MS=300000`. Leave
   `# FLY_API_TOKEN=` commented out when using `fly auth login`; if you set a
   scoped deploy token, wrap the value in quotes (`FLY_API_TOKEN="FlyV1 ..."`)
   because `fly tokens create deploy` produces a token containing a space.

   Clear any inherited Fly target or auth override variables and load the file
   into your current shell for the remaining commands:

   ```bash
   unset FLY_APP_NAME FLY_PRIMARY_REGION FLY_VM_SIZE FLY_VM_MEMORY \
     JOB_SERVER_IDLE_EXIT_MS FLY_API_TOKEN FLY_ACCESS_TOKEN \
     FLYCTL_INTERNAL_ACCESS_TOKEN_FILE
   set -a
   . "./.env.job-server.${ENVIRONMENT:?Set ENVIRONMENT to staging or production}"
   set +a
   ```

3. **Verify or create the Fly app.**

   - **Initial setup (first time for this environment):** Set `FLY_ORG` to the
     organization slug from step 1, list apps in that organization fail-closed,
     and create the app only if it is absent. If the name is already listed,
     the command halts so you can inspect `fly status --app "$FLY_APP_NAME"`
     to verify its organization owner and app purpose before proceeding.

     ```bash
     (
       set -eu
       : "${FLY_ORG:?Set FLY_ORG to your Fly organization slug}"
       : "${FLY_APP_NAME:?Load .env.job-server.<environment> first}"
       org_apps="$(fly apps list --org "$FLY_ORG" --quiet)"
       if printf '%s\n' "$org_apps" | grep -Fxq -- "$FLY_APP_NAME"; then
         printf 'App %s already exists in org %s. Inspect fly status --app %s to verify its owner and purpose before proceeding.\n' \
           "$FLY_APP_NAME" "$FLY_ORG" "$FLY_APP_NAME" >&2
         exit 1
       fi
       fly apps create "$FLY_APP_NAME" --org "$FLY_ORG"
       fly status --app "$FLY_APP_NAME"
     )
     ```

   - **Subsequent redeploys:** Skip app creation and step 4 secret staging.
     Verify the target app's organization owner and purpose first, then jump to
     step 5:

     ```bash
     fly status --app "$FLY_APP_NAME"
     ```

4. **Stage the server's runtime secrets (initial setup only).** First capture a
   private no-clobber snapshot of any existing Fly secret names in this app.
   `fly secrets list` never prints values, so inspect `fly-secrets-before.txt`
   and halt if any pre-existing key lacks a stored prior value in your password
   manager before overwriting.

   ```bash
   (
     set -eu
     : "${ENVIRONMENT:?Set ENVIRONMENT to staging or production}"
     : "${FLY_APP_NAME:?Load .env.job-server.<environment> first}"
     umask 077
     snapshot_dir="${TMPDIR:-/tmp}/job-server-before-${ENVIRONMENT}"
     mkdir -p "$snapshot_dir"
     chmod 700 "$snapshot_dir"
     snapshot_file="${snapshot_dir}/fly-secrets-before.txt"
     tmp="$(mktemp "${snapshot_dir}/fly-secrets.XXXXXX")"
     trap 'rm -f "$tmp"' EXIT
     fly secrets list --app "$FLY_APP_NAME" > "$tmp"
     if [ ! -s "$tmp" ]; then
       printf 'fly secrets list returned empty output; refusing to save snapshot.\n' >&2
       exit 1
     fi
     if [ -e "$snapshot_file" ] || ! ln "$tmp" "$snapshot_file" 2>/dev/null; then
       printf 'Keeping existing snapshot %s (not overwritten).\n' "$snapshot_file" >&2
     fi
   )
   ```

   Generate a unique `AVA_JOB_SERVER_SECRET` for this environment and save it in
   your password manager before importing (Fly never reveals secret values
   again). Set `SUPABASE_URL` for this environment, then read the secret values
   silently from stdin into a private temporary file outside the repository
   under `umask 077` so values never appear in shell history, shell traces, or
   process arguments.

   ```bash
   openssl rand -hex 32   # save as this environment's AVA_JOB_SERVER_SECRET
   ```

   ```bash
   (
     set +x
     set -eu
     : "${FLY_APP_NAME:?Load .env.job-server.<environment> first}"
     : "${SUPABASE_URL:?Set SUPABASE_URL for this environment}"
     umask 077
     secrets_file="$(mktemp "${TMPDIR:-/tmp}/job-server-secrets.XXXXXX")"
     trap 'rm -f "$secrets_file"' EXIT
     printf '%s' 'SB_SECRET_KEY: ' >&2
     IFS= read -r -s sb_secret_key
     printf '\n' >&2
     printf '%s' 'AVA_JOB_SERVER_SECRET: ' >&2
     IFS= read -r -s job_server_secret
     printf '\n' >&2
     for val in "$SUPABASE_URL" "$sb_secret_key" "$job_server_secret"; do
       if [ -z "$(printf '%s' "$val" | tr -d '[:space:]')" ]; then
         printf 'All secret values must be non-empty.\n' >&2
         exit 1
       fi
     done
     printf 'SUPABASE_URL=%s\nSB_SECRET_KEY=%s\nAVA_JOB_SERVER_SECRET=%s\n' \
       "$SUPABASE_URL" "$sb_secret_key" "$job_server_secret" > "$secrets_file"
     fly secrets import --app "$FLY_APP_NAME" --stage < "$secrets_file"
   )
   ```

   Verify that all three secret names were staged:

   ```bash
   fly secrets list --app "$FLY_APP_NAME"
   ```

   Confirm `SUPABASE_URL`, `SB_SECRET_KEY`, and `AVA_JOB_SERVER_SECRET` are
   listed. `--stage` records the secrets without starting a machine yet.

   **Undo / restore Fly secrets:** Using `fly-secrets-before.txt`, restore any
   key that existed before this step via stdin (`fly secrets import --stage`),
   unset only keys newly introduced in this step (`fly secrets unset --stage`),
   apply with `fly secrets deploy` if a machine already exists, and verify with
   `fly secrets list`:

   ```bash
   (
     set +x
     set -eu
     : "${ENVIRONMENT:?Set ENVIRONMENT to staging or production}"
     : "${FLY_APP_NAME:?Load .env.job-server.<environment> first}"
     snapshot_file="${TMPDIR:-/tmp}/job-server-before-${ENVIRONMENT}/fly-secrets-before.txt"
     if [ ! -s "$snapshot_file" ]; then
       printf 'Missing snapshot %s; inspect fly secrets list manually before restoring.\n' "$snapshot_file" >&2
       exit 1
     fi
     umask 077
     restore_file="$(mktemp "${TMPDIR:-/tmp}/job-server-fly-restore.XXXXXX")"
     trap 'rm -f "$restore_file"' EXIT
     set --
     for key in SUPABASE_URL SB_SECRET_KEY AVA_JOB_SERVER_SECRET; do
       if grep -Eq "(^|[[:space:]|])${key}([[:space:]|]|$)" "$snapshot_file"; then
         printf 'Prior %s: ' "$key" >&2
         IFS= read -r -s prior_val
         printf '\n' >&2
         if [ -z "$(printf '%s' "$prior_val" | tr -d '[:space:]')" ]; then
           printf 'Prior value for %s is required from your password manager.\n' "$key" >&2
           exit 1
         fi
         printf '%s=%s\n' "$key" "$prior_val" >> "$restore_file"
       else
         set -- "$@" "$key"
       fi
     done
     if [ -s "$restore_file" ]; then
       fly secrets import --app "$FLY_APP_NAME" --stage < "$restore_file"
     fi
     if [ "$#" -gt 0 ]; then
       fly secrets unset --app "$FLY_APP_NAME" --stage "$@"
     fi
     if [ -n "$(fly machine list --app "$FLY_APP_NAME" --quiet)" ]; then
       fly secrets deploy --app "$FLY_APP_NAME"
     fi
     fly secrets list --app "$FLY_APP_NAME"
   )
   ```

5. **Deploy (first deploy and subsequent redeploys).** From the repository
   root:

   ```bash
   pnpm deploy:job-server <environment>
   ```

   On initial deploy, this renders `apps/job-server/deploy/fly.toml.template`,
   verifies your Fly credentials, builds `apps/job-server/Dockerfile`, and
   creates 1 machine (`--ha=false`) with the staged secrets.

   On subsequent redeploys, Fly sends `SIGTERM` to the running machine and
   waits up to 30 seconds (`kill_timeout`). The server immediately stops
   claiming new jobs, answers `503` to `POST /wake`, aborts any active job,
   releases it back to `queued` with its latest saved state without consuming
   an attempt (within the 25-second `FORCED_EXIT_MS` ceiling), and exits `0`.
   The new machine boots and resumes the queued job.

6. **Verify the machine, endpoints, and logs directly.**

   ```bash
   fly status --app "$FLY_APP_NAME"
   fly machine list --app "$FLY_APP_NAME"
   fly scale show --app "$FLY_APP_NAME"
   ```

   Confirm exactly 1 machine in `iad`, size `shared-cpu-1x`, memory `512mb`.

   Check `GET /healthz` and confirm unauthenticated `POST /wake` is rejected:

   ```bash
   curl -sS "https://$FLY_APP_NAME.fly.dev/healthz"
   # Expected: {"status":"ok"}

   curl -sS -o /dev/null -w "%{http_code}\n" -X POST "https://$FLY_APP_NAME.fly.dev/wake"
   # Expected: 401
   ```

   Inspect logs:

   ```bash
   fly logs --app "$FLY_APP_NAME"
   ```

   Confirm structured JSON logs contain only safe metadata (IDs, statuses,
   reasons, error names/codes) and no secrets or payloads. Fastify runs with
   `disableRequestLogging: true`, so routine `GET /healthz` and `POST /wake`
   requests do not emit per-request log lines.

7. **Configure Supabase edge secrets (with backup and restore path).**

   First, capture a private no-clobber snapshot of existing edge secret names
   before making any change. `supabase secrets list` does not show values, so
   inspect `edge-secrets-before.txt` and halt if `AVA_JOB_SERVER_URL` or
   `AVA_JOB_SERVER_SECRET` is already listed and lacks a stored prior value in
   your password manager before overwriting.

   ```bash
   (
     set -eu
     : "${ENVIRONMENT:?Set ENVIRONMENT to staging or production}"
     : "${SUPABASE_PROJECT_REF:?Set SUPABASE_PROJECT_REF for this environment}"
     umask 077
     snapshot_dir="${TMPDIR:-/tmp}/job-server-before-${ENVIRONMENT}"
     mkdir -p "$snapshot_dir"
     chmod 700 "$snapshot_dir"
     snapshot_file="${snapshot_dir}/edge-secrets-before.txt"
     tmp="$(mktemp "${snapshot_dir}/edge-secrets.XXXXXX")"
     trap 'rm -f "$tmp"' EXIT
     supabase secrets list --project-ref "$SUPABASE_PROJECT_REF" > "$tmp"
     if [ ! -s "$tmp" ]; then
       printf 'supabase secrets list returned empty output; refusing to save snapshot.\n' >&2
       exit 1
     fi
     if [ -e "$snapshot_file" ] || ! ln "$tmp" "$snapshot_file" 2>/dev/null; then
       printf 'Keeping existing snapshot %s (not overwritten).\n' "$snapshot_file" >&2
     fi
   )
   ```

   When neither secret was previously set, set `SUPABASE_URL` and
   `SUPABASE_PUBLISHABLE_KEY`, then confirm a signed-in request to
   `POST /functions/v1/jobs/wake` currently answers `503` (reading the user JWT
   silently from stdin into a private curl header file):

   ```bash
   (
     set +x
     set -eu
     : "${SUPABASE_URL:?Set SUPABASE_URL for this environment}"
     : "${SUPABASE_PUBLISHABLE_KEY:?Set SUPABASE_PUBLISHABLE_KEY for this environment}"
     umask 077
     headers_file="$(mktemp "${TMPDIR:-/tmp}/job-server-wake-headers.XXXXXX")"
     trap 'rm -f "$headers_file"' EXIT
     printf '%s' 'Signed-in user JWT: ' >&2
     IFS= read -r -s user_jwt
     printf '\n' >&2
     if [ -z "$(printf '%s' "$user_jwt" | tr -d '[:space:]')" ]; then
       printf 'Signed-in user JWT must be non-empty.\n' >&2
       exit 1
     fi
     printf 'Authorization: Bearer %s\napikey: %s\n' \
       "$user_jwt" "$SUPABASE_PUBLISHABLE_KEY" > "$headers_file"
     curl -sS -o /dev/null -w '%{http_code}\n' \
       -X POST "${SUPABASE_URL}/functions/v1/jobs/wake" \
       -H "@${headers_file}" \
       -H 'Content-Type: application/json' \
       -d '{}'
   )
   ```

   Expected HTTP status before setting secrets: `503`.

   Set `SUPABASE_PROJECT_REF` and write the edge secrets for this environment
   via `--env-file` (matching the Fly app and the exact `AVA_JOB_SERVER_SECRET`
   staged in step 4):

   ```bash
   (
     set +x
     set -eu
     : "${SUPABASE_PROJECT_REF:?Set SUPABASE_PROJECT_REF for this environment}"
     : "${FLY_APP_NAME:?Load .env.job-server.<environment> first}"
     umask 077
     edge_secrets_file="$(mktemp "${TMPDIR:-/tmp}/job-server-edge-secrets.XXXXXX")"
     trap 'rm -f "$edge_secrets_file"' EXIT
     printf '%s' 'AVA_JOB_SERVER_SECRET: ' >&2
     IFS= read -r -s job_server_secret
     printf '\n' >&2
     if [ -z "$(printf '%s' "$job_server_secret" | tr -d '[:space:]')" ]; then
       printf 'AVA_JOB_SERVER_SECRET must be non-empty.\n' >&2
       exit 1
     fi
     printf 'AVA_JOB_SERVER_URL=https://%s.fly.dev\nAVA_JOB_SERVER_SECRET=%s\n' \
       "$FLY_APP_NAME" "$job_server_secret" > "$edge_secrets_file"
     supabase secrets set --project-ref "$SUPABASE_PROJECT_REF" \
       --env-file "$edge_secrets_file"
   )
   ```

   **Undo / restore edge secrets (all 4 prior-state cases):** Using
   `edge-secrets-before.txt`, handle each prior state without unsetting
   pre-existing keys or placing secrets in command arguments:
   - Neither key existed: unset both `AVA_JOB_SERVER_URL` and
     `AVA_JOB_SERVER_SECRET` so `jobs/wake` returns to `503`.
   - Both keys existed: restore both prior values via `--env-file` and unset
     nothing.
   - Only `AVA_JOB_SERVER_URL` existed: restore prior `AVA_JOB_SERVER_URL` via
     `--env-file` and unset only `AVA_JOB_SERVER_SECRET`.
   - Only `AVA_JOB_SERVER_SECRET` existed: restore prior `AVA_JOB_SERVER_SECRET`
     via `--env-file` and unset only `AVA_JOB_SERVER_URL`.

   ```bash
   (
     set +x
     set -eu
     : "${ENVIRONMENT:?Set ENVIRONMENT to staging or production}"
     : "${SUPABASE_PROJECT_REF:?Set SUPABASE_PROJECT_REF for this environment}"
     snapshot_file="${TMPDIR:-/tmp}/job-server-before-${ENVIRONMENT}/edge-secrets-before.txt"
     if [ ! -s "$snapshot_file" ]; then
       printf 'Missing snapshot %s; inspect supabase secrets list manually before restoring.\n' "$snapshot_file" >&2
       exit 1
     fi
     umask 077
     restore_file="$(mktemp "${TMPDIR:-/tmp}/job-server-edge-restore.XXXXXX")"
     trap 'rm -f "$restore_file"' EXIT
     set --
     for key in AVA_JOB_SERVER_URL AVA_JOB_SERVER_SECRET; do
       if grep -Eq "(^|[[:space:]|])${key}([[:space:]|]|$)" "$snapshot_file"; then
         printf 'Prior %s: ' "$key" >&2
         IFS= read -r -s prior_val
         printf '\n' >&2
         if [ -z "$(printf '%s' "$prior_val" | tr -d '[:space:]')" ]; then
           printf 'Prior value for %s is required from your password manager.\n' "$key" >&2
           exit 1
         fi
         printf '%s=%s\n' "$key" "$prior_val" >> "$restore_file"
       else
         set -- "$@" "$key"
       fi
     done
     if [ -s "$restore_file" ]; then
       supabase secrets set --project-ref "$SUPABASE_PROJECT_REF" \
         --env-file "$restore_file"
     fi
     if [ "$#" -gt 0 ]; then
       supabase secrets unset --project-ref "$SUPABASE_PROJECT_REF" "$@"
     fi
   )
   ```

8. **Live wake-from-stopped and idle-stop acceptance (required in staging
   before production).**

   a. Wait roughly 6 minutes (longer than the 5-minute
      `JOB_SERVER_IDLE_EXIT_MS`) with no queued jobs, then verify the machine
      stopped cleanly:

      ```bash
      fly status --app "$FLY_APP_NAME"
      fly logs --app "$FLY_APP_NAME"
      ```

      Confirm `fly status` shows the machine `stopped` and `fly logs` shows
      `Shutting down.` with `"reason":"idle"`.

   b. **Do not prewarm `/healthz`.** Send a real signed-in
      `POST /functions/v1/jobs/wake` request directly against the stopped
      machine (reading the user JWT silently into a private curl header file)
      and measure the total time:

      ```bash
      (
        set +x
        set -eu
        : "${SUPABASE_URL:?Set SUPABASE_URL for this environment}"
        : "${SUPABASE_PUBLISHABLE_KEY:?Set SUPABASE_PUBLISHABLE_KEY for this environment}"
        umask 077
        headers_file="$(mktemp "${TMPDIR:-/tmp}/job-server-cold-wake-headers.XXXXXX")"
        trap 'rm -f "$headers_file"' EXIT
        printf '%s' 'Signed-in user JWT: ' >&2
        IFS= read -r -s user_jwt
        printf '\n' >&2
        if [ -z "$(printf '%s' "$user_jwt" | tr -d '[:space:]')" ]; then
          printf 'Signed-in user JWT must be non-empty.\n' >&2
          exit 1
        fi
        printf 'Authorization: Bearer %s\napikey: %s\n' \
          "$user_jwt" "$SUPABASE_PUBLISHABLE_KEY" > "$headers_file"
        curl -sS -o /dev/null -w '%{http_code} %{time_total}s\n' \
          -X POST "${SUPABASE_URL}/functions/v1/jobs/wake" \
          -H "@${headers_file}" \
          -H 'Content-Type: application/json' \
          -d '{}'
      )
      ```

      Confirm the response is HTTP `204` and `time_total` finishes comfortably
      within the 10-second `WAKE_TIMEOUT_MS` budget.

   c. Confirm the machine started and remains a single machine:

      ```bash
      fly status --app "$FLY_APP_NAME"
      fly machine list --app "$FLY_APP_NAME"
      ```

      Confirm state is `started` and machine count is still `1`.

   d. Wait roughly 6 minutes again with no queued work, then confirm
      `fly status --app "$FLY_APP_NAME"` returns to `stopped` and `fly logs`
      shows `Shutting down.` with `"reason":"idle"`.

   e. Once live acceptance passes, delete the temporary pre-change snapshot
      directory:

      ```bash
      rm -rf "${TMPDIR:-/tmp}/job-server-before-${ENVIRONMENT:?Set ENVIRONMENT to staging or production}"
      ```

9. **Production rollout.** Only after all checks in steps 2 through 8 pass on
   `staging`, repeat steps 2 through 8 for `production` using a separate Fly
   app name in `.env.job-server.production`, production's `SUPABASE_URL` and
   `SB_SECRET_KEY`, and a freshly generated production `AVA_JOB_SERVER_SECRET`.

## Geocoding release prerequisites

Deploying the core job server on Fly alone does not enable dataset geocoding.
Releasing dataset geocoding separately requires all three of the following:

1. A job server build that registers the `geocode_dataset` batch handler in
   `JOB_HANDLER_FACTORIES` (the core build has an empty handler registry and
   fails any claimed job as `unsupported_job_type`).
2. Matching `AVA_JOB_SERVER_URL` and `AVA_JOB_SERVER_SECRET` edge secrets set
   on the target Supabase project.
3. `GEOAPIFY_API_KEY` staged and deployed on the target environment's job
   server Fly app.

## Operations

### Local development

See `## Running it locally` in
[job-server-architecture.md](job-server-architecture.md) for copying
`.env.job-server.example` to `.env.job-server.local`, running
`pnpm dev:job-server`, and wiring local edge functions via `.env.example.edge`.

### Rotating the shared secret

First confirm the current (prior) `AVA_JOB_SERVER_SECRET` is recorded in your
password manager so you can restore Fly if the Supabase update fails. Generate a
new 32-byte hex secret and save it in your password manager before rotating. The
command below runs under `set -eu`, so if updating Fly fails, Supabase is never
modified (during a normal rotation any `POST /jobs/wake` during the brief
handoff answers `502`, while already-queued jobs remain in Postgres and are
picked up by the next wake):

```bash
openssl rand -hex 32
```

```bash
(
  set +x
  set -eu
  : "${FLY_APP_NAME:?Load .env.job-server.<environment> first}"
  : "${SUPABASE_PROJECT_REF:?Set SUPABASE_PROJECT_REF for this environment}"
  umask 077
  rotate_dir="$(mktemp -d "${TMPDIR:-/tmp}/job-server-rotate.XXXXXX")"
  trap 'rm -rf "$rotate_dir"' EXIT
  printf '%s' 'New AVA_JOB_SERVER_SECRET: ' >&2
  IFS= read -r -s new_job_server_secret
  printf '\n' >&2
  if [ -z "$(printf '%s' "$new_job_server_secret" | tr -d '[:space:]')" ]; then
    printf 'New AVA_JOB_SERVER_SECRET must be non-empty.\n' >&2
    exit 1
  fi
  printf 'AVA_JOB_SERVER_SECRET=%s\n' "$new_job_server_secret" \
    > "${rotate_dir}/fly.env"
  printf 'AVA_JOB_SERVER_SECRET=%s\n' "$new_job_server_secret" \
    > "${rotate_dir}/edge.env"
  fly secrets import --app "$FLY_APP_NAME" < "${rotate_dir}/fly.env"
  supabase secrets set --project-ref "$SUPABASE_PROJECT_REF" \
    --env-file "${rotate_dir}/edge.env"
)
```

If `fly secrets import` succeeded and `supabase secrets set` failed, restore the
prior `AVA_JOB_SERVER_SECRET` on Fly via stdin so both sides match again:

```bash
(
  set +x
  set -eu
  : "${FLY_APP_NAME:?Load .env.job-server.<environment> first}"
  umask 077
  restore_file="$(mktemp "${TMPDIR:-/tmp}/job-server-rotate-restore.XXXXXX")"
  trap 'rm -f "$restore_file"' EXIT
  printf '%s' 'Prior AVA_JOB_SERVER_SECRET: ' >&2
  IFS= read -r -s prior_job_server_secret
  printf '\n' >&2
  if [ -z "$(printf '%s' "$prior_job_server_secret" | tr -d '[:space:]')" ]; then
    printf 'Prior AVA_JOB_SERVER_SECRET must be non-empty.\n' >&2
    exit 1
  fi
  printf 'AVA_JOB_SERVER_SECRET=%s\n' "$prior_job_server_secret" \
    > "$restore_file"
  fly secrets import --app "$FLY_APP_NAME" < "$restore_file"
)
```

### Pausing the job server

To stop the machine without deleting the app, find its machine ID and stop it
(Fly sends `SIGTERM` and waits up to `kill_timeout` so any running job releases
cleanly):

```bash
fly machine list --app "$FLY_APP_NAME"
fly machine stop <machine-id> --app "$FLY_APP_NAME"
```

Because `auto_start_machines = true`, a subsequent `POST /wake` starts the
machine again. To prevent wakes from starting it during maintenance, also unset
or point away `AVA_JOB_SERVER_URL` on the Supabase project (after recording the
current value to restore later).

### Deploying from CI (optional)

Create a deploy token scoped to a single app and store it as a CI secret (or in
your local gitignored `.env.job-server.<environment>` as quoted
`FLY_API_TOKEN="FlyV1 ..."` because `fly tokens create deploy` produces a
two-word token containing a space). Never commit it and never reuse a token
across staging and production:

```bash
fly tokens create deploy --app "$FLY_APP_NAME"
```

`deploy-job-server.sh` clears inherited Fly config and auth override variables
from the calling shell so credentials from one environment cannot leak into
another, and reads `FLY_API_TOKEN` only from a `.env.job-server.<environment>`
file. A CI Bash step should build that temporary file inside a private
`mktemp -d` directory outside the repository and Docker build context with
`set +x`, `umask 077`, and Bash `printf 'FLY_API_TOKEN=%q\n'`, then pass it via
`AVA_JOB_SERVER_DEPLOY_ENV_FILE`:

```bash
(
  set +x
  set -euo pipefail
  : "${ENVIRONMENT:?Set ENVIRONMENT to staging or production}"
  : "${FLY_APP_NAME:?Set FLY_APP_NAME}"
  : "${FLY_PRIMARY_REGION:?Set FLY_PRIMARY_REGION}"
  : "${FLY_VM_SIZE:?Set FLY_VM_SIZE}"
  : "${FLY_VM_MEMORY:?Set FLY_VM_MEMORY}"
  : "${JOB_SERVER_IDLE_EXIT_MS:?Set JOB_SERVER_IDLE_EXIT_MS}"
  : "${FLY_API_TOKEN:?Set FLY_API_TOKEN}"
  umask 077
  ci_env_dir="$(mktemp -d "${TMPDIR:-/tmp}/job-server-ci-env.XXXXXX")"
  trap 'rm -rf "$ci_env_dir"' EXIT
  ci_env_file="${ci_env_dir}/.env.job-server.${ENVIRONMENT}"
  {
    printf 'FLY_APP_NAME=%s\n' "$FLY_APP_NAME"
    printf 'FLY_PRIMARY_REGION=%s\n' "$FLY_PRIMARY_REGION"
    printf 'FLY_VM_SIZE=%s\n' "$FLY_VM_SIZE"
    printf 'FLY_VM_MEMORY=%s\n' "$FLY_VM_MEMORY"
    printf 'JOB_SERVER_IDLE_EXIT_MS=%s\n' "$JOB_SERVER_IDLE_EXIT_MS"
    printf 'FLY_API_TOKEN=%q\n' "$FLY_API_TOKEN"
  } > "$ci_env_file"
  AVA_JOB_SERVER_DEPLOY_ENV_FILE="$ci_env_file" \
    apps/job-server/deploy/deploy-job-server.sh "$ENVIRONMENT"
)
```

### Rolling back

To roll back by commit, start from a clean git working tree, set `ENVIRONMENT`
and `TARGET_COMMIT`, and let the subshell return to your previous branch while
preserving the deploy exit status:

```bash
(
  set -eu
  : "${ENVIRONMENT:?Set ENVIRONMENT to staging or production}"
  : "${TARGET_COMMIT:?Set TARGET_COMMIT to the last good commit SHA}"
  if [ -n "$(git status --porcelain)" ]; then
    printf 'Working tree is dirty. Commit or clean changes before rolling back.\n' >&2
    exit 1
  fi
  git switch --detach "$TARGET_COMMIT"
  deploy_status=0
  pnpm deploy:job-server "$ENVIRONMENT" || deploy_status=$?
  git switch -
  exit "$deploy_status"
)
```

To roll back directly to an earlier Fly image without rebuilding, first list
recorded image references. Current Fly and Supabase edge secrets stay in place
during an image rollback:

```bash
fly releases --app "$FLY_APP_NAME" --image
```

Set `ENVIRONMENT` and `IMAGE_REF` to the immutable digest reference from
`fly releases`, clear inherited Fly config and credential overrides before
sourcing `.env.job-server.${ENVIRONMENT}`, and deploy:

```bash
(
  set -eu
  : "${ENVIRONMENT:?Set ENVIRONMENT to staging or production}"
  : "${IMAGE_REF:?Set IMAGE_REF from fly releases --image}"
  unset FLY_APP_NAME FLY_PRIMARY_REGION FLY_VM_SIZE FLY_VM_MEMORY \
    JOB_SERVER_IDLE_EXIT_MS FLY_API_TOKEN FLY_ACCESS_TOKEN \
    FLYCTL_INTERNAL_ACCESS_TOKEN_FILE
  set -a
  . "./.env.job-server.${ENVIRONMENT}"
  set +a
  rollback_dir="$(mktemp -d "${TMPDIR:-/tmp}/job-server-rollback.XXXXXX")"
  trap 'rm -rf "$rollback_dir"' EXIT
  apps/job-server/deploy/render-fly-config.sh > "${rollback_dir}/fly.toml"
  fly deploy \
    --config "${rollback_dir}/fly.toml" \
    --app "$FLY_APP_NAME" \
    --image "$IMAGE_REF" \
    --ha=false
)
```

### Changing the machine

Edit `FLY_VM_SIZE`, `FLY_VM_MEMORY`, or `JOB_SERVER_IDLE_EXIT_MS` in
`.env.job-server.<environment>` and run `pnpm deploy:job-server <environment>`
again. Keep `--ha=false` (1 machine) so the scale-to-zero behavior and single
worker sizing stay consistent.
