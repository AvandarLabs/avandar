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
| Health check | `GET /healthz`, interval `5s`, timeout `2s`, grace `3s` | Answers `200` `{"status":"ok"}`. |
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
   (`staging` or `production`, both gitignored). Set `ENVIRONMENT` to `staging`
   first (or `production` when rolling out production in step 9):

   ```bash
   ENVIRONMENT=staging
   cp .env.job-server.deploy.example ".env.job-server.${ENVIRONMENT}"
   ```

   Set `FLY_APP_NAME` to a distinct app name for this environment. Keep
   `FLY_PRIMARY_REGION=iad`, `FLY_VM_SIZE=shared-cpu-1x`,
   `FLY_VM_MEMORY=512mb`, and `JOB_SERVER_IDLE_EXIT_MS=300000`. Leave
   `# FLY_API_TOKEN=` commented out when using `fly auth login`; if you set a
   scoped deploy token, wrap the value in quotes (`FLY_API_TOKEN="FlyV1 ..."`)
   because `fly tokens create deploy` produces a token containing a space.

   Load the file through the checked env loader with `--reset-operator-env`.
   This clears inherited Fly target/auth variables and any prior operator
   session variables (`FLY_ORG`, `SUPABASE_PROJECT_REF`, `SUPABASE_URL`,
   `SUPABASE_PUBLISHABLE_KEY`, `MACHINE_ID`, `EXPECTED_COMMIT`, `VERIFIED_SHA`,
   `VERIFIED_IMAGE_REF`, `IMAGE_REF`, `TARGET_COMMIT`, `CYCLE_START_UTC`),
   validates quoting without tracing secrets, and prints the loaded target
   identity (`ENVIRONMENT`, `FLY_APP_NAME`, `FLY_PRIMARY_REGION`) to inspect
   before running any secrets step:

   ```bash
   . apps/job-server/deploy/load-deploy-env.sh --reset-operator-env "${ENVIRONMENT:?Set ENVIRONMENT to staging or production}" &&
     printf 'Loaded %s target: FLY_APP_NAME=%s FLY_PRIMARY_REGION=%s\n' \
       "$ENVIRONMENT" "$FLY_APP_NAME" "$FLY_PRIMARY_REGION"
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
       apps_json="$(fly apps list --org "$FLY_ORG" --json)"
       printf '%s' "$apps_json" | node -e '
         const fs = require("node:fs");
         const targetApp = process.argv[1];
         const targetOrg = process.argv[2];
         const apps = JSON.parse(fs.readFileSync(0, "utf8"));
         if (!Array.isArray(apps)) {
           console.error("Expected JSON array from fly apps list.");
           process.exit(1);
         }
         apps.forEach((app) => {
           if (app === null || typeof app !== "object" || typeof app.Name !== "string") {
             console.error("Malformed app entry in fly apps list output.");
             process.exit(1);
           }
           const slug =
             app.Organization && typeof app.Organization.Slug === "string"
               ? app.Organization.Slug.trim()
               : "";
           if (slug.length > 0 && slug !== targetOrg) {
             console.error(`Unexpected org slug "${slug}" in --org "${targetOrg}" listing.`);
             process.exit(1);
           }
           if (app.Name.trim() === targetApp) {
             console.error(
               `App ${targetApp} already exists in org ${targetOrg}. Inspect fly status --app ${targetApp} to verify its owner and purpose before proceeding.`,
             );
             process.exit(1);
           }
         });
       ' "$FLY_APP_NAME" "$FLY_ORG"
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

4. **Stage the server's runtime secrets (initial setup only).** First capture an
   identity-bound, atomic no-clobber JSON snapshot of any existing Fly secret
   names in this app. `fly secrets list --json` never prints values, so inspect
   `fly-secrets-before.json` and halt if any pre-existing key lacks a stored
   prior value in your password manager before overwriting.

   ```bash
   (
     set -eu
     : "${ENVIRONMENT:?Set ENVIRONMENT to staging or production}"
     : "${FLY_ORG:?Set FLY_ORG to your Fly organization slug}"
     : "${FLY_APP_NAME:?Load .env.job-server.<environment> first}"
     umask 077
     snapshot_file="${TMPDIR:-/tmp}/job-server-before-${ENVIRONMENT}/fly-secrets-before.json"
     secrets_json="$(fly secrets list --app "$FLY_APP_NAME" --json)"
     printf '%s' "$secrets_json" | node apps/job-server/deploy/secrets-snapshot.mjs save \
       --file "$snapshot_file" \
       --kind fly \
       --environment "$ENVIRONMENT" \
       --org "$FLY_ORG" \
       --app "$FLY_APP_NAME"
   )
   ```

   Generate a unique `AVA_JOB_SERVER_SECRET` for this environment and save it in
   your password manager before importing (Fly never reveals secret values
   again). Confirm `FLY_APP_NAME` from step 2 and set `SUPABASE_URL` for this
   environment, then read the secret values silently from stdin into a private
   temporary file outside the repository under `umask 077` so values never
   appear in shell history, shell traces, or process arguments. These hidden
   `read -r -s` prompts accept single-line values without line breaks, `'`, or
   trailing `\` (matching `openssl rand -hex 32` and standard keys).

   ```bash
   openssl rand -hex 32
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
     printf '%s' "$SUPABASE_URL" | \
       node apps/job-server/deploy/format-dotenv-entry.mjs --key SUPABASE_URL \
       > "$secrets_file"
     printf '%s' "$sb_secret_key" | \
       node apps/job-server/deploy/format-dotenv-entry.mjs --key SB_SECRET_KEY \
       >> "$secrets_file"
     printf '%s' "$job_server_secret" | \
       node apps/job-server/deploy/format-dotenv-entry.mjs --key AVA_JOB_SERVER_SECRET \
       >> "$secrets_file"
     fly secrets import --app "$FLY_APP_NAME" --stage < "$secrets_file"
   )
   ```

   Verify that all three secret names were staged:

   ```bash
   fly secrets list --app "$FLY_APP_NAME"
   ```

   Confirm `SUPABASE_URL`, `SB_SECRET_KEY`, and `AVA_JOB_SERVER_SECRET` are
   listed. `--stage` records the secrets without starting a machine yet.

   **Undo / restore Fly secrets:** Using `fly-secrets-before.json`, first check
   machine cardinality (`fly machine list --json`: `0` machines stages only, `1`
   machine stages and applies with `fly secrets deploy`, anything else fails
   closed before writing secrets). Then classify the keys against the
   identity-bound snapshot, encode all prior values with
   `format-dotenv-entry.mjs` before any mutating Fly call, restore pre-existing
   keys via stdin (`fly secrets import --stage`), unset newly added keys (`fly
   secrets unset --stage`), deploy only when cardinality is `1`, and verify with
   `fly secrets list`.

   - **Prior-value file and descriptor hygiene:** When creating temporary
     prior-value files under `umask 077` (`0600`) outside the repository, write
     exact bytes without appending a trailing newline or an accidental editor
     UTF-8 BOM. Alternatively, pass a readable password-manager descriptor such
     as `/dev/fd/...`, but never reuse a consumed `/dev/fd/...` descriptor (a
     pipe or process-substitution descriptor is at EOF after one read). Remove
     temporary prior-value files with `rm -f` once verified.
   - **Valid UTF-8 text unsupported by single-quoted dotenv** (contains `'`,
     trailing `\`, or line breaks): the block stops before any Fly or Supabase
     write. Do not reuse a consumed `/dev/fd/...` descriptor. Do not restore
     `CR` (`\r`), `CRLF` (`\r\n`), or any multi-line value without a verified
     byte-preserving path via browser Dashboard forms, because HTML `<textarea>`
     controls normalize `CR` and `CRLF` to `LF`, silently altering bytes: stop
     before mutating either side and run a coordinated secret
     replacement/rotation with a fresh single-line secret (such as
     `openssl rand -hex 32`) on both Fly and Supabase. For valid single-line
     UTF-8 text containing `'` or trailing `\` (no `CR`/`CRLF` or unverified
     line breaks), restore the verified value manually from a fresh source via
     the Fly Dashboard, or run a coordinated secret replacement/rotation on both
     sides (do not assume any UI or API preserves arbitrary binary bytes). Fly
     Dashboard edits can remain staged until applied: when `machine_count` is
     `0`, after your final Fly Dashboard edit, run
     `fly secrets sync --app "$FLY_APP_NAME"` on the deploying computer so local
     `flyctl` updates its cached secret version beyond any prior local `--stage`
     call; do not run `fly secrets deploy` on an empty app (it fails when no
     machines exist); only if `fly secrets sync` succeeds, verify
     `fly secrets list --app "$FLY_APP_NAME"` and proceed to the first
     `pnpm deploy:job-server <environment>` (`fly deploy`), which creates the
     first machine with the latest staged secrets; when `machine_count` is `1`,
     apply staged secrets via the Dashboard **Deploy Secrets** action if shown,
     or run `fly secrets sync --app "$FLY_APP_NAME"` followed by
     `fly secrets deploy --app "$FLY_APP_NAME"`, then verify
     `fly secrets list --app "$FLY_APP_NAME"` (and if edge secrets are already
     configured, verify `GET /healthz` `200` and signed-in
     `POST /functions/v1/jobs/wake` `204`).
   - **Malformed or non-representable backup material** (empty/EOF file,
     consumed descriptor, NUL bytes, or invalid UTF-8 bytes): the block stops
     before any Fly or Supabase write. Stop immediately: Fly secrets are
     injected as UTF-8 process environment strings and Supabase Edge Function
     secrets are UTF-8 text strings (`Deno.env.get`), so neither Dashboard nor
     API can be relied on to restore raw NUL bytes or invalid UTF-8 bytes
     verbatim. Reacquire a verified valid UTF-8 original from your password
     manager before retrying, or plan a coordinated secret replacement/rotation
     across both Fly and Supabase.

   ```bash
   (
     set +x
     set -eu
     : "${ENVIRONMENT:?Set ENVIRONMENT to staging or production}"
     : "${FLY_ORG:?Set FLY_ORG to your Fly organization slug}"
     : "${FLY_APP_NAME:?Load .env.job-server.<environment> first}"
     snapshot_file="${TMPDIR:-/tmp}/job-server-before-${ENVIRONMENT}/fly-secrets-before.json"
     machines_json="$(fly machine list --app "$FLY_APP_NAME" --json)"
     machine_count="$(printf '%s' "$machines_json" | node -e '
       const fs = require("node:fs");
       const machines = JSON.parse(fs.readFileSync(0, "utf8"));
       if (!Array.isArray(machines) || machines.length > 1) {
         console.error("Expected 0 or 1 machine in fly machine list --json.");
         process.exit(1);
       }
       if (machines.length === 1) {
         const machine = machines[0];
         if (
           machine === null ||
           typeof machine !== "object" ||
           Array.isArray(machine) ||
           typeof machine.id !== "string" ||
           machine.id.trim().length === 0
         ) {
           console.error("Expected machine object with non-blank string id in fly machine list --json.");
           process.exit(1);
         }
       }
       console.log(machines.length);
     ')"
     classified="$(node apps/job-server/deploy/secrets-snapshot.mjs classify \
       --file "$snapshot_file" \
       --kind fly \
       --environment "$ENVIRONMENT" \
       --org "$FLY_ORG" \
       --app "$FLY_APP_NAME" \
       --keys SUPABASE_URL,SB_SECRET_KEY,AVA_JOB_SERVER_SECRET)"
     umask 077
     restore_file="$(mktemp "${TMPDIR:-/tmp}/job-server-fly-restore.XXXXXX")"
     trap 'rm -f "$restore_file"' EXIT
     set --
     for key in SUPABASE_URL SB_SECRET_KEY AVA_JOB_SERVER_SECRET; do
       if printf '%s\n' "$classified" | grep -Fxq "present:${key}"; then
         printf 'Path to private file/FD for prior %s: ' "$key" >&2
         IFS= read -r prior_file
         if [ -z "$prior_file" ] || [ ! -r "$prior_file" ] || [ -d "$prior_file" ]; then
           printf 'Readable prior-value file or descriptor required for %s.\n' "$key" >&2
           exit 1
         fi
         node apps/job-server/deploy/format-dotenv-entry.mjs --key "$key" \
           < "$prior_file" >> "$restore_file"
       elif printf '%s\n' "$classified" | grep -Fxq "absent:${key}"; then
         set -- "$@" "$key"
       else
         printf 'Unexpected snapshot classification for %s.\n' "$key" >&2
         exit 1
       fi
     done
     if [ -s "$restore_file" ]; then
       fly secrets import --app "$FLY_APP_NAME" --stage < "$restore_file"
     fi
     if [ "$#" -gt 0 ]; then
       fly secrets unset --app "$FLY_APP_NAME" --stage "$@"
     fi
     if [ "$machine_count" -eq 1 ]; then
       fly secrets deploy --app "$FLY_APP_NAME"
     fi
     fly secrets list --app "$FLY_APP_NAME" --json
   )
   ```

5. **Deploy (first deploy and subsequent redeploys).** Start from a clean git
   checkout (`git status --porcelain` empty) for release deploys so the
   embedded `org.opencontainers.image.revision` image label records a clean
   40-hex commit SHA without a `-dirty` suffix. From the repository root:

   ```bash
   pnpm deploy:job-server <environment>
   ```

   On initial deploy, this renders `apps/job-server/deploy/fly.toml.template`,
   verifies your Fly credentials, builds `apps/job-server/Dockerfile`, embeds
   `org.opencontainers.image.revision`, and creates 1 machine (`--ha=false`)
   with the staged secrets.

   On subsequent redeploys of a running machine, Fly sends `SIGTERM` and waits
   up to 30 seconds (`kill_timeout`). The server immediately stops claiming new
   jobs, answers `503` to `POST /wake`, and aborts `shutdownSignal` on any
   active job. Settlement is conditional: if the handler already completed a
   non-cancelled outcome, the server finishes it; if claim ownership was lost,
   settlement is skipped; otherwise (on abort, throw, or the 5-second
   `UNRESPONSIVE_HANDLER_GRACE_MS` cleanup grace timeout), the server releases
   the job back to `queued` with its latest saved state without consuming an
   attempt. If an in-flight claim, settlement write, HTTP server close, or the
   25-second `FORCED_EXIT_MS` ceiling fails, the server logs the error and
   exits `1`, leaving any unreleased job to stale-heartbeat recovery after 2
   minutes.

   **Stopped-machine redeploys:** Observed current `flyctl` can update an
   already-stopped machine in place and leave it `stopped`, skipping
   deploy-time smoke and health checks. Always run the step 6 post-update
   verification below after routine redeploys, secret rotation, rollback, and
   machine sizing changes (starting the machine if it stayed `stopped`).

6. **Verify the machine, provenance, endpoints, and logs directly.**

   ```bash
   fly status --app "$FLY_APP_NAME"
   fly machine list --app "$FLY_APP_NAME"
   fly scale show --app "$FLY_APP_NAME"
   ```

   Confirm exactly 1 machine in `iad`, size `shared-cpu-1x`, memory `512mb`. If
   an update left the machine `stopped`, start it explicitly (or probe
   `GET /healthz` below to wake it) before checking health and logs:

   ```bash
   fly machine start "${MACHINE_ID:?Set MACHINE_ID from fly machine list}" \
     --app "$FLY_APP_NAME" --wait
   ```

   Verify deployed image provenance and record the printed `<MachineID>`,
   40-hex commit SHA, and canonical immutable
   `registry.fly.io/<app>@sha256:<64-hex>` image reference (do not rely on
   mutable `--image-label` tags). Set `EXPECTED_COMMIT` to the 40-hex commit
   SHA you deployed, and set `MACHINE_ID` from `fly machine list` when
   inspecting the single machine (required after a digest-only rollback so
   `fly image show "$MACHINE_ID"` inspects the machine directly):

   ```bash
   (
     set -eu
     : "${FLY_APP_NAME:?Load .env.job-server.<environment> first}"
     : "${EXPECTED_COMMIT:?Set EXPECTED_COMMIT to the deployed 40-hex commit SHA}"
     if [ -n "${MACHINE_ID:-}" ]; then
       image_json="$(fly image show "$MACHINE_ID" --app "$FLY_APP_NAME" --json)"
       printf '%s' "$image_json" | node apps/job-server/deploy/verify-image-provenance.mjs \
         --expected-commit "$EXPECTED_COMMIT" \
         --app "$FLY_APP_NAME" \
         --machine "$MACHINE_ID"
     else
       image_json="$(fly image show --app "$FLY_APP_NAME" --json)"
       printf '%s' "$image_json" | node apps/job-server/deploy/verify-image-provenance.mjs \
         --expected-commit "$EXPECTED_COMMIT" \
         --app "$FLY_APP_NAME"
     fi
   )
   ```

   Record both the verified 40-hex commit SHA and the printed immutable
   `registry.fly.io/<app>@sha256:<64-hex>` reference in your deployment log so
   direct-image rollback can target that exact digest later.

   Check `GET /healthz` and confirm unauthenticated `POST /wake` is rejected:

   ```bash
   curl -fsS "https://${FLY_APP_NAME}.fly.dev/healthz"
   curl -sS -o /dev/null -w '%{http_code}\n' -X POST "https://${FLY_APP_NAME}.fly.dev/wake"
   ```

   Expected responses: `200` `{"status":"ok"}` for `GET /healthz` and `401` for
   unauthenticated `POST /wake`.

   Inspect finite recent logs (always include `--no-tail` in verification
   commands; omit `--no-tail` only when intentionally live-tailing in an
   interactive troubleshooting session):

   ```bash
   fly logs --app "$FLY_APP_NAME" --no-tail
   ```

   Confirm structured JSON logs contain only safe metadata (IDs, statuses,
   reasons, error names/codes) and no secrets or payloads. Fastify runs with
   `disableRequestLogging: true`, so routine `GET /healthz` and `POST /wake`
   requests do not emit per-request log lines.

7. **Configure Supabase edge secrets (with backup and restore path).**

   First, capture an identity-bound, atomic no-clobber JSON snapshot of existing
   edge secret names before making any change. `supabase secrets list --output
   json` does not show values, so inspect `edge-secrets-before.json` and halt if
   `AVA_JOB_SERVER_URL` or `AVA_JOB_SERVER_SECRET` is already listed and lacks a
   stored prior value in your password manager before overwriting.

   ```bash
   (
     set -eu
     : "${ENVIRONMENT:?Set ENVIRONMENT to staging or production}"
     : "${SUPABASE_PROJECT_REF:?Set SUPABASE_PROJECT_REF for this environment}"
     umask 077
     snapshot_file="${TMPDIR:-/tmp}/job-server-before-${ENVIRONMENT}/edge-secrets-before.json"
     secrets_json="$(supabase secrets list --project-ref "$SUPABASE_PROJECT_REF" --output json)"
     printf '%s' "$secrets_json" | node apps/job-server/deploy/secrets-snapshot.mjs save \
       --file "$snapshot_file" \
       --kind edge \
       --environment "$ENVIRONMENT" \
       --project-ref "$SUPABASE_PROJECT_REF"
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

   Confirm `FLY_APP_NAME` from step 2, set `SUPABASE_PROJECT_REF` for this
   environment, and write the edge secrets via `--env-file` (matching the Fly
   app and the exact `AVA_JOB_SERVER_SECRET` staged in step 4). This hidden
   `read -r -s` prompt accepts a single-line value without line breaks, `'`, or
   trailing `\` (matching `openssl rand -hex 32` and standard keys):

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
     printf 'https://%s.fly.dev' "$FLY_APP_NAME" | \
       node apps/job-server/deploy/format-dotenv-entry.mjs --key AVA_JOB_SERVER_URL \
       > "$edge_secrets_file"
     printf '%s' "$job_server_secret" | \
       node apps/job-server/deploy/format-dotenv-entry.mjs --key AVA_JOB_SERVER_SECRET \
       >> "$edge_secrets_file"
     supabase secrets set --project-ref "$SUPABASE_PROJECT_REF" \
       --env-file "$edge_secrets_file"
   )
   ```

   **Undo / restore edge secrets (all 4 prior-state cases):** Using
   `edge-secrets-before.json`, handle each prior state without unsetting
   pre-existing keys, placing secrets in command arguments, or pairing an old
   value with a newly introduced key in any intermediate state (in mixed cases,
   `supabase secrets unset` removes the newly introduced key BEFORE
   `supabase secrets set --env-file` restores the sole prior key):
   - Neither key existed: unset both `AVA_JOB_SERVER_URL` and
     `AVA_JOB_SERVER_SECRET` in one call so `jobs/wake` returns to `503`.
   - Both keys existed: restore both prior values in one `--env-file` call and
     unset nothing.
   - Only `AVA_JOB_SERVER_URL` existed: unset `AVA_JOB_SERVER_SECRET` first,
     then restore prior `AVA_JOB_SERVER_URL` via `--env-file`.
   - Only `AVA_JOB_SERVER_SECRET` existed: unset `AVA_JOB_SERVER_URL` first,
     then restore prior `AVA_JOB_SERVER_SECRET` via `--env-file`.

   Every prior value is encoded literally with `format-dotenv-entry.mjs` before
   any `supabase` call:

   - **Prior-value file and descriptor hygiene:** When creating temporary
     prior-value files under `umask 077` (`0600`) outside the repository, write
     exact bytes without appending a trailing newline or an accidental editor
     UTF-8 BOM. Alternatively, pass a readable file descriptor such as
     `/dev/fd/...`, but never reuse a consumed `/dev/fd/...` descriptor (a pipe
     or process-substitution descriptor is at EOF after one read). Remove
     temporary prior-value files with `rm -f` once verified.
   - **Valid UTF-8 text unsupported by single-quoted dotenv** (contains `'`,
     trailing `\`, or line breaks): the block stops before any Fly or Supabase
     write. Do not reuse a consumed `/dev/fd/...` descriptor. Do not restore
     `CR` (`\r`) or `CRLF` (`\r\n`) values via the Supabase Dashboard
     (`Edge Functions` -> `Secrets`): Supabase Studio's secret editor uses an
     HTML `<textarea>`, which normalizes `CR` and `CRLF` to `LF`, silently
     altering bytes. Stop before mutating either side and run a coordinated
     secret replacement/rotation with a fresh single-line secret on both Fly and
     Supabase. For valid UTF-8 text without `CR` or `CRLF` (single-line `'` or
     trailing `\`, or pure `LF` only when LF-only text is acceptable), restore
     the verified value manually from a fresh source via the Supabase Dashboard
     (`Edge Functions` -> `Secrets`), or run a coordinated secret
     replacement/rotation on both sides (do not assume any UI or API preserves
     arbitrary binary bytes).
   - **Malformed or non-representable backup material** (empty/EOF file,
     consumed descriptor, NUL bytes, or invalid UTF-8 bytes): the block stops
     before any Fly or Supabase write. Stop immediately: Fly secrets are
     injected as UTF-8 process environment strings and Supabase Edge Function
     secrets are UTF-8 text strings (`Deno.env.get`), so neither Dashboard nor
     API can be relied on to restore raw NUL bytes or invalid UTF-8 bytes
     verbatim. Reacquire a verified valid UTF-8 original from your password
     manager before retrying, or plan a coordinated secret replacement/rotation
     across both Fly and Supabase.

   ```bash
   (
     set +x
     set -eu
     : "${ENVIRONMENT:?Set ENVIRONMENT to staging or production}"
     : "${SUPABASE_PROJECT_REF:?Set SUPABASE_PROJECT_REF for this environment}"
     snapshot_file="${TMPDIR:-/tmp}/job-server-before-${ENVIRONMENT}/edge-secrets-before.json"
     classified="$(node apps/job-server/deploy/secrets-snapshot.mjs classify \
       --file "$snapshot_file" \
       --kind edge \
       --environment "$ENVIRONMENT" \
       --project-ref "$SUPABASE_PROJECT_REF" \
       --keys AVA_JOB_SERVER_URL,AVA_JOB_SERVER_SECRET)"
     umask 077
     restore_file="$(mktemp "${TMPDIR:-/tmp}/job-server-edge-restore.XXXXXX")"
     trap 'rm -f "$restore_file"' EXIT
     set --
     for key in AVA_JOB_SERVER_URL AVA_JOB_SERVER_SECRET; do
       if printf '%s\n' "$classified" | grep -Fxq "present:${key}"; then
         printf 'Path to private file/FD for prior %s: ' "$key" >&2
         IFS= read -r prior_file
         if [ -z "$prior_file" ] || [ ! -r "$prior_file" ] || [ -d "$prior_file" ]; then
           printf 'Readable prior-value file or descriptor required for %s.\n' "$key" >&2
           exit 1
         fi
         node apps/job-server/deploy/format-dotenv-entry.mjs --key "$key" \
           < "$prior_file" >> "$restore_file"
       elif printf '%s\n' "$classified" | grep -Fxq "absent:${key}"; then
         set -- "$@" "$key"
       else
         printf 'Unexpected snapshot classification for %s.\n' "$key" >&2
         exit 1
       fi
     done
     if [ "$#" -gt 0 ]; then
       supabase secrets unset --project-ref "$SUPABASE_PROJECT_REF" "$@"
     fi
     if [ -s "$restore_file" ]; then
       supabase secrets set --project-ref "$SUPABASE_PROJECT_REF" \
         --env-file "$restore_file"
     fi
   )
   ```

8. **Live wake-from-stopped and idle-stop acceptance (required in staging
   before production).**

   a. First ensure the machine is `stopped` before capturing `CYCLE_START_UTC`,
      because a machine still `started` from step 5 or step 6 already began its
      cycle before the baseline. Set `MACHINE_ID` from
      `fly machine list --app "$FLY_APP_NAME"`, inspect
      `fly machine status "$MACHINE_ID" --app "$FLY_APP_NAME" --json` (or
      `fly status`), and if it is still `started`, either wait for it to idle
      out or let the block below stop it cleanly with `--wait-timeout 60s`.
      Once `stopped`, record `CYCLE_START_UTC` in your shell and start one
      controlled cycle with `fly machine start --wait`:

      ```bash
      unset CYCLE_START_UTC
      (
        set -eu
        : "${FLY_APP_NAME:?Load .env.job-server.<environment> first}"
        : "${MACHINE_ID:?Set MACHINE_ID from fly machine list}"
        status_json="$(fly machine status "$MACHINE_ID" --app "$FLY_APP_NAME" --json)" || exit $?
        machine_state="$(printf '%s' "$status_json" | node -e '
          const fs = require("node:fs");
          const status = JSON.parse(fs.readFileSync(0, "utf8"));
          if (status === null || typeof status !== "object" || typeof status.state !== "string") {
            console.error("Expected machine status JSON with string state.");
            process.exit(1);
          }
          console.log(status.state);
        ')" || exit $?
        if [ "$machine_state" = "started" ]; then
          fly machine stop "$MACHINE_ID" --app "$FLY_APP_NAME" --wait-timeout 60s || exit $?
          sleep 1
        elif [ "$machine_state" != "stopped" ]; then
          printf 'Expected machine state stopped or started, got: %s\n' "$machine_state" >&2
          exit 1
        fi
      ) && {
        _cycle_start="$(date -u +%Y-%m-%dT%H:%M:%SZ)" &&
          if fly machine start "$MACHINE_ID" --app "$FLY_APP_NAME" --wait; then
            CYCLE_START_UTC="$_cycle_start"
            unset _cycle_start
          else
            _start_rc=$?
            unset _cycle_start CYCLE_START_UTC
            (exit "$_start_rc")
          fi
      }
      ```

      Wait roughly 6 minutes (longer than the 5-minute
      `JOB_SERVER_IDLE_EXIT_MS`) with no queued jobs, then verify this single
      post-baseline cycle stopped cleanly with zero restarts, clean exit
      metadata (exit code `0`, no signals, no OOM kill, no requested stop), an
      app idle shutdown log, and zero error-level app runtime logs (a broken
      `claimNext` RPC still logs an error and exits `0` on idle, and an HTTP
      close failure logs an error after `"Shutting down."` and exits `1`).
      Passing this check proves a clean idle stop and leaves the machine
      naturally `stopped` for step 8b:

      ```bash
      (
        set -eu
        : "${FLY_APP_NAME:?Load .env.job-server.<environment> first}"
        : "${MACHINE_ID:?Set MACHINE_ID from fly machine list}"
        : "${CYCLE_START_UTC:?Set CYCLE_START_UTC before the idle cycle started}"
        check_dir="$(mktemp -d "${TMPDIR:-/tmp}/job-server-accept.XXXXXX")"
        trap 'rm -rf "$check_dir"' EXIT
        fly machine status "$MACHINE_ID" --app "$FLY_APP_NAME" --json \
          > "${check_dir}/status.json"
        fly logs --app "$FLY_APP_NAME" --machine "$MACHINE_ID" --no-tail --json \
          > "${check_dir}/logs.json"
        node apps/job-server/deploy/verify-idle-acceptance.mjs \
          --status "${check_dir}/status.json" \
          --logs "${check_dir}/logs.json" \
          --since "$CYCLE_START_UTC"
      )
      ```

   b. **Do not prewarm `/healthz` and do not run `fly machine start`.** Keep
      steps 8b through 8d strictly separate from step 8a, starting from the
      naturally `stopped` state left by step 8a. Local checks do not prove Fly
      cold-start latency: live staging step 8b (against an un-prewarmed
      `stopped` machine) is required before production rollout. First confirm
      the machine is `stopped` and capture a fresh `CYCLE_START_UTC` in your
      shell right before sending the cold wake so step 8d scopes its
      verification strictly to this wake-and-idle cycle:

      ```bash
      unset CYCLE_START_UTC
      (
        set -eu
        : "${FLY_APP_NAME:?Load .env.job-server.<environment> first}"
        : "${MACHINE_ID:?Set MACHINE_ID from fly machine list}"
        status_json="$(fly machine status "$MACHINE_ID" --app "$FLY_APP_NAME" --json)" || exit $?
        printf '%s' "$status_json" | node -e '
          const fs = require("node:fs");
          const status = JSON.parse(fs.readFileSync(0, "utf8"));
          if (status === null || typeof status !== "object" || status.state !== "stopped") {
            console.error(`Expected stopped machine before cold wake, got: ${String(status?.state ?? "unknown")}`);
            process.exit(1);
          }
        ' || exit $?
      ) &&
        CYCLE_START_UTC="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
      ```

      Then send a real signed-in `POST /functions/v1/jobs/wake` request
      directly against the stopped machine (reading the user JWT silently into
      a private curl header file) and measure the total time:

      ```bash
      (
        set +x
        set -eu
        : "${CYCLE_START_UTC:?Run the stopped-state preflight check immediately above first}"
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
      within the 10-second `WAKE_TIMEOUT_MS` budget. If `time_total` approaches
      or exceeds `10s`, inspect `fly logs --app "$FLY_APP_NAME" --no-tail` and
      `fly machine status "$MACHINE_ID" --app "$FLY_APP_NAME" --json` to check
      cold-boot and `/healthz` readiness timing (currently interval `5s`,
      timeout `2s`, grace `3s`) and tune machine size or `WAKE_TIMEOUT_MS`
      before proceeding to production.

   c. Confirm the machine started and remains a single machine:

      ```bash
      fly status --app "$FLY_APP_NAME"
      fly machine list --app "$FLY_APP_NAME"
      ```

      Confirm state is `started` and machine count is still `1`.

   d. Wait roughly 6 minutes again with no queued work, then re-run the step 8a
      `verify-idle-acceptance.mjs` check (using the `CYCLE_START_UTC` captured
      right before step 8b) to confirm this single post-baseline cycle returned
      cleanly to `stopped` with `"Shutting down."` `"reason":"idle"` and zero
      errors.

   e. **Redeploy-while-stopped check (separate from step 8b):** While the
      machine is `stopped`, run `pnpm deploy:job-server "$ENVIRONMENT"` from a
      clean checkout and verify step 6 post-update checks: note if Fly left the
      machine `stopped`, start it via `fly machine start "$MACHINE_ID" --app
      "$FLY_APP_NAME" --wait` (or probe `GET /healthz`), confirm `200`
      `{"status":"ok"}`, set `EXPECTED_COMMIT` and run the step 6
      `verify-image-provenance.mjs` check to verify the commit SHA and record
      the immutable `registry.fly.io/<app>@sha256:<64-hex>` digest, and inspect
      clean `--no-tail` logs.

   f. Once live acceptance passes, delete the temporary pre-change snapshot
      directory:

      ```bash
      (
        set -eu
        case "${ENVIRONMENT:-}" in
          staging | production) ;;
          *)
            printf 'ENVIRONMENT must be staging or production.\n' >&2
            exit 1
            ;;
        esac
        rm -rf "${TMPDIR:-/tmp}/job-server-before-${ENVIRONMENT}"
      )
      ```

9. **Production rollout.** Only after all checks in steps 2 through 8 pass on
   `staging`, open a **new terminal shell** for `production` so no staging
   shell state carries over. Run step 2 with `ENVIRONMENT=production` (which
   also resets operator variables via `--reset-operator-env`), then verify
   distinct production values for `FLY_APP_NAME`, `SUPABASE_PROJECT_REF`, and
   `SUPABASE_URL` before running any secrets step. Repeat steps 2 through 8 for
   `production` using a separate Fly app name in `.env.job-server.production`,
   production's `SUPABASE_URL` and `SB_SECRET_KEY`, and a freshly generated
   production `AVA_JOB_SERVER_SECRET`.

## Geocoding release prerequisites

Deploying the core job server on Fly alone does not enable dataset geocoding.
Releasing dataset geocoding separately requires all three of the following:

1. A job server build whose verified `org.opencontainers.image.revision` commit
   registers the `geocode_dataset` batch handler in `JOB_HANDLER_FACTORIES`
   (the core build has an empty handler registry and fails any claimed job as
   `unsupported_job_type`). Confirm from the deployed commit SHA verified in
   step 6:

   ```bash
   git show "${VERIFIED_SHA:?Set VERIFIED_SHA from step 6}:apps/job-server/src/jobHandlers/jobHandlers.ts"
   ```

2. Matching `AVA_JOB_SERVER_URL` and `AVA_JOB_SERVER_SECRET` edge secrets set
   on the target Supabase project.
3. `GEOAPIFY_API_KEY` staged and deployed on the target environment's job
   server Fly app.

**Incompatible-rollback guard:** This fail-closed sequence applies to **both**
commit rollback and direct-image rollback whenever rolling back to a core-only
job server build (empty handler registry) after geocoding producers are active,
because a core-only build will claim and fail `geocode_dataset` jobs as
`unsupported_job_type`:
1. Disable incompatible producers first so no new `geocode_dataset` jobs enter
   the queue.
2. Drain existing `queued` and `running` incompatible jobs while an active
   compatible worker is still running (or explicitly cancel those jobs).
3. Verify zero `queued` or `running` incompatible jobs remain; unknown queue
   state blocks rollback.
4. Keep incompatible producers disabled throughout rollback until a compatible
   build is restored and verified.

## Operations

### Local development

See `## Running it locally` in
[job-server-architecture.md](job-server-architecture.md) for copying
`.env.job-server.example` to `.env.job-server.local`, running
`pnpm dev:job-server`, and wiring local edge functions via `.env.example.edge`.

### Rotating the shared secret

First confirm the current (prior) `AVA_JOB_SERVER_SECRET` is recorded in your
password manager so you can recover if either side fails. Generate a new
32-byte hex secret and save it in your password manager before rotating. The
command below runs under `set -eu`, so a Fly failure stops before Supabase is
touched (during a normal rotation any `POST /jobs/wake` during the brief
handoff answers `502`, while already-queued jobs remain in Postgres and are
picked up by the next wake). **Ambiguous failures on either side:** any
non-zero exit from `fly secrets import` or `supabase secrets set` (such as a
timeout, transport error, or machine-restart failure) can still leave remote
state modified, including staged Fly secrets or an already-applied Supabase
secret. Treat any failed rotation as ambiguous and run the recovery block below to
resynchronize both sides to the prior secret. The hidden `read -r -s` prompt
below accepts a single-line value without line breaks, `'`, or trailing `\`
(matching `openssl rand -hex 32` and standard keys):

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
  printf '%s' "$new_job_server_secret" | \
    node apps/job-server/deploy/format-dotenv-entry.mjs --key AVA_JOB_SERVER_SECRET \
    > "${rotate_dir}/fly.env"
  cp "${rotate_dir}/fly.env" "${rotate_dir}/edge.env"
  fly secrets import --app "$FLY_APP_NAME" < "${rotate_dir}/fly.env"
  supabase secrets set --project-ref "$SUPABASE_PROJECT_REF" \
    --env-file "${rotate_dir}/edge.env"
)
```

If either `fly secrets import` or `supabase secrets set` fails (or exits
ambiguously), inspect `fly secrets list --app "$FLY_APP_NAME" --json` and
restore the prior `AVA_JOB_SERVER_SECRET` on **both** Fly (via stdin, clearing
any staged secret and applying) and Supabase (via `--env-file`) so the two
sides cannot remain unsynchronized:

- **Prior-value file and descriptor hygiene:** When creating a temporary
  prior-value file under `umask 077` (`0600`) outside the repository, write
  exact bytes without appending a trailing newline or an accidental editor
  UTF-8 BOM. Alternatively, pass a readable file descriptor such as
  `/dev/fd/...`, but never reuse a consumed `/dev/fd/...` descriptor (a pipe or
  process-substitution descriptor is at EOF after one read). Remove temporary
  prior-value files with `rm -f` once verified.
- **Valid UTF-8 text unsupported by single-quoted dotenv** (contains `'`,
  trailing `\`, or line breaks): the block stops before any Fly or Supabase
  write. Do not reuse a consumed `/dev/fd/...` descriptor. Do not restore `CR`
  (`\r`), `CRLF` (`\r\n`), or any multi-line value without a verified
  byte-preserving path on both platforms via browser Dashboard forms, because
  HTML `<textarea>` controls (including Supabase Studio's secret editor)
  normalize `CR` and `CRLF` to `LF`: stop before mutating either side and run a
  coordinated secret replacement/rotation with a fresh single-line secret (such
  as `openssl rand -hex 32`) on both Fly and Supabase. For valid single-line
  UTF-8 text containing `'` or trailing `\` (no `CR`/`CRLF` or unverified line
  breaks), restore the verified value manually from a fresh source via both the
  Fly Dashboard and the Supabase Dashboard (`Edge Functions` -> `Secrets`) (do
  not assume any UI or API preserves arbitrary binary bytes). Supabase Edge
  secret edits apply immediately while Fly Dashboard edits can remain staged on
  an existing machine: apply staged Fly secrets before verifying (use the
  Dashboard **Deploy Secrets** action if shown, or run
  `fly secrets sync --app "$FLY_APP_NAME"` followed by
  `fly secrets deploy --app "$FLY_APP_NAME"`), then complete the post-recovery
  `GET /healthz` (`200`) and signed-in `POST /functions/v1/jobs/wake` (`204`)
  verification below.
- **Malformed or non-representable backup material** (empty/EOF file, consumed
  descriptor, NUL bytes, or invalid UTF-8 bytes): the block stops before any
  Fly or Supabase write. Stop immediately: Fly secrets are injected as UTF-8
  process environment strings and Supabase Edge Function secrets are UTF-8 text
  strings (`Deno.env.get`), so neither Dashboard nor API can be relied on to
  restore raw NUL bytes or invalid UTF-8 bytes verbatim. Reacquire a verified
  valid UTF-8 original from your password manager before retrying, or plan a
  coordinated secret replacement/rotation across both Fly and Supabase.

```bash
(
  set +x
  set -eu
  : "${FLY_APP_NAME:?Load .env.job-server.<environment> first}"
  : "${SUPABASE_PROJECT_REF:?Set SUPABASE_PROJECT_REF for this environment}"
  umask 077
  restore_dir="$(mktemp -d "${TMPDIR:-/tmp}/job-server-rotate-restore.XXXXXX")"
  trap 'rm -rf "$restore_dir"' EXIT
  printf '%s' 'Path to private file/FD for Prior AVA_JOB_SERVER_SECRET: ' >&2
  IFS= read -r prior_secret_file
  if [ -z "$prior_secret_file" ] || [ ! -r "$prior_secret_file" ] || [ -d "$prior_secret_file" ]; then
    printf 'Readable prior-value file or descriptor required for AVA_JOB_SERVER_SECRET.\n' >&2
    exit 1
  fi
  node apps/job-server/deploy/format-dotenv-entry.mjs --key AVA_JOB_SERVER_SECRET \
    < "$prior_secret_file" > "${restore_dir}/fly.env"
  cp "${restore_dir}/fly.env" "${restore_dir}/edge.env"
  fly secrets list --app "$FLY_APP_NAME" --json > /dev/null
  fly secrets import --app "$FLY_APP_NAME" < "${restore_dir}/fly.env"
  supabase secrets set --project-ref "$SUPABASE_PROJECT_REF" \
    --env-file "${restore_dir}/edge.env"
)
```

After rotation or recovery, complete the step 6 post-update verification (start
the machine if it stayed `stopped` and inspect `fly logs --app "$FLY_APP_NAME"
--no-tail`) AND verify both `GET /healthz` (`200`) and a signed-in
`POST /functions/v1/jobs/wake` (`204`, proving Fly and Supabase share the exact
same secret):

```bash
(
  set +x
  set -eu
  : "${FLY_APP_NAME:?Load .env.job-server.<environment> first}"
  : "${SUPABASE_URL:?Set SUPABASE_URL for this environment}"
  : "${SUPABASE_PUBLISHABLE_KEY:?Set SUPABASE_PUBLISHABLE_KEY for this environment}"
  curl -fsS "https://${FLY_APP_NAME}.fly.dev/healthz" > /dev/null
  umask 077
  headers_file="$(mktemp "${TMPDIR:-/tmp}/job-server-rotate-wake.XXXXXX")"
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
  wake_status="$(curl -sS -o /dev/null -w '%{http_code}' \
    -X POST "${SUPABASE_URL}/functions/v1/jobs/wake" \
    -H "@${headers_file}" \
    -H 'Content-Type: application/json' \
    -d '{}')"
  if [ "$wake_status" != "204" ]; then
    printf 'Expected HTTP 204 from jobs/wake after rotation, got %s.\n' \
      "$wake_status" >&2
    exit 1
  fi
)
```

### Pausing the job server

Because `auto_start_machines = true`, stopping a machine alone does not prevent
incoming traffic from waking it. During maintenance, unset
`AVA_JOB_SERVER_URL` only (never point `AVA_JOB_SERVER_URL` at another host,
which would send the bearer token there), cordon the machine before stopping it
with `--wait-timeout 60s` so Fly sends `SIGTERM` and gives running jobs time to
release cleanly, and verify both `stopped` and `cordoned` state:

```bash
(
  set -eu
  : "${FLY_APP_NAME:?Load .env.job-server.<environment> first}"
  : "${MACHINE_ID:?Set MACHINE_ID from fly machine list}"
  : "${SUPABASE_PROJECT_REF:?Set SUPABASE_PROJECT_REF for this environment}"
  supabase secrets unset --project-ref "$SUPABASE_PROJECT_REF" AVA_JOB_SERVER_URL
  fly machine cordon "$MACHINE_ID" --app "$FLY_APP_NAME"
  fly machine stop "$MACHINE_ID" --app "$FLY_APP_NAME" --wait-timeout 60s
  fly machine status "$MACHINE_ID" --app "$FLY_APP_NAME" --json | node -e '
    const fs = require("node:fs");
    const status = JSON.parse(fs.readFileSync(0, "utf8"));
    if (status.state !== "stopped" || status.cordoned !== true) {
      console.error("Expected stopped and cordoned machine, got:", status.state, status.cordoned);
      process.exit(1);
    }
  '
)
```

You can also confirm an unauthenticated `GET https://$FLY_APP_NAME.fly.dev/healthz`
request does not wake the cordoned machine while paused.

To resume after maintenance, uncordon the machine first, restore
`AVA_JOB_SERVER_URL` via `--env-file`, and verify `GET /healthz` (followed by a
signed-in wake check):

```bash
(
  set -eu
  : "${FLY_APP_NAME:?Load .env.job-server.<environment> first}"
  : "${MACHINE_ID:?Set MACHINE_ID from fly machine list}"
  : "${SUPABASE_PROJECT_REF:?Set SUPABASE_PROJECT_REF for this environment}"
  umask 077
  url_file="$(mktemp "${TMPDIR:-/tmp}/job-server-resume-url.XXXXXX")"
  trap 'rm -f "$url_file"' EXIT
  fly machine uncordon "$MACHINE_ID" --app "$FLY_APP_NAME"
  printf 'AVA_JOB_SERVER_URL=https://%s.fly.dev\n' "$FLY_APP_NAME" > "$url_file"
  supabase secrets set --project-ref "$SUPABASE_PROJECT_REF" --env-file "$url_file"
  curl -fsS "https://${FLY_APP_NAME}.fly.dev/healthz"
)
```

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

**Incompatible-rollback guard:** This fail-closed sequence applies to **both**
commit rollback and direct-image rollback before rolling back to a core-only
image (empty handler registry) when incompatible job types (such as
`geocode_dataset`) exist:
1. Disable incompatible producers first so no new incompatible jobs are
   enqueued.
2. Drain existing `queued` and `running` incompatible jobs while an active
   compatible worker is running (or explicitly cancel them).
3. Verify zero `queued` or `running` incompatible jobs remain; unknown queue
   state blocks rollback.
4. Keep incompatible producers disabled throughout rollback until a compatible
   build is restored and verified.

To roll back by commit, start from a clean git working tree, set `ENVIRONMENT`
and `TARGET_COMMIT`, and let the subshell return to your previous branch while
preserving the deploy exit status:

```bash
(
  set -eu
  : "${ENVIRONMENT:?Set ENVIRONMENT to staging or production}"
  : "${TARGET_COMMIT:?Set TARGET_COMMIT to the last good commit SHA}"
  git_status="$(git status --porcelain)"
  if [ -n "$git_status" ]; then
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

To roll back directly to an earlier Fly image without rebuilding, use the
immutable `registry.fly.io/<app>@sha256:<64-hex>` reference and 40-hex
`EXPECTED_COMMIT` recorded in step 6. `fly releases --app "$FLY_APP_NAME"
--image` is for release history (mutable deployment tags) only and does not
supply an immutable digest. Current Fly and Supabase edge secrets stay in place
during an image rollback:

```bash
fly releases --app "$FLY_APP_NAME" --image
```

Set `ENVIRONMENT`, `IMAGE_REF` (`registry.fly.io/${FLY_APP_NAME}@sha256:<64-hex>`
from step 6), and `EXPECTED_COMMIT` (the matching 40-hex commit SHA from step
6; optionally also set `MACHINE_ID`, or let the block resolve the singleton
machine ID from `fly machine list`). The block below loads
`.env.job-server.${ENVIRONMENT}` through the checked env loader (clearing
inherited Fly target/auth overrides while preserving `IMAGE_REF` and
`EXPECTED_COMMIT`), rejects malformed `EXPECTED_COMMIT` values, mutable tags,
wrong-app repositories, or malformed digests before invoking `fly deploy`, and
verifies post-deploy provenance against that machine via
`fly image show "$MACHINE_ID"` so digest-only deploys (`Tag: ""`) verify
reliably:

```bash
(
  set -eu
  : "${ENVIRONMENT:?Set ENVIRONMENT to staging or production}"
  : "${IMAGE_REF:?Set IMAGE_REF to the immutable digest from step 6}"
  : "${EXPECTED_COMMIT:?Set EXPECTED_COMMIT to the 40-hex commit SHA from step 6}"
  . apps/job-server/deploy/load-deploy-env.sh "$ENVIRONMENT"
  if [ "${#EXPECTED_COMMIT}" -ne 40 ] || \
    ! printf '%s' "$EXPECTED_COMMIT" | grep -Eq '^[0-9a-f]{40}$'; then
    printf 'EXPECTED_COMMIT must be a clean 40-hex commit SHA.\n' >&2
    exit 1
  fi
  image_digest="${IMAGE_REF#*@}"
  if [ "${IMAGE_REF%%@*}" != "registry.fly.io/${FLY_APP_NAME}" ] || \
    [ "$IMAGE_REF" != "registry.fly.io/${FLY_APP_NAME}@${image_digest}" ] || \
    ! printf '%s' "$image_digest" | grep -Eq '^sha256:[0-9a-f]{64}$'; then
    printf 'IMAGE_REF must match registry.fly.io/%s@sha256:<64-hex>.\n' \
      "$FLY_APP_NAME" >&2
    exit 1
  fi
  target_machine_id="${MACHINE_ID:-}"
  if [ -n "$target_machine_id" ]; then
    case "$target_machine_id" in
      *[[:space:]]*)
        printf 'MACHINE_ID must be a single non-blank ID.\n' >&2
        exit 1
        ;;
    esac
  fi
  rollback_dir="$(mktemp -d "${TMPDIR:-/tmp}/job-server-rollback.XXXXXX")"
  trap 'rm -rf "$rollback_dir"' EXIT
  apps/job-server/deploy/render-fly-config.sh > "${rollback_dir}/fly.toml"
  fly deploy \
    --config "${rollback_dir}/fly.toml" \
    --app "$FLY_APP_NAME" \
    --image "$IMAGE_REF" \
    --ha=false
  if [ -z "$target_machine_id" ]; then
    machines_json="$(fly machine list --app "$FLY_APP_NAME" --json)"
    target_machine_id="$(printf '%s' "$machines_json" | node -e '
      const fs = require("node:fs");
      const machines = JSON.parse(fs.readFileSync(0, "utf8"));
      if (
        !Array.isArray(machines) ||
        machines.length !== 1 ||
        machines[0] === null ||
        typeof machines[0] !== "object" ||
        Array.isArray(machines[0]) ||
        typeof machines[0].id !== "string" ||
        machines[0].id.trim().length === 0
      ) {
        console.error("Expected exactly 1 machine with a non-blank string id in fly machine list --json.");
        process.exit(1);
      }
      console.log(machines[0].id.trim());
    ')"
  fi
  image_json="$(fly image show "$target_machine_id" --app "$FLY_APP_NAME" --json)"
  printf '%s' "$image_json" | node apps/job-server/deploy/verify-image-provenance.mjs \
    --expected-commit "$EXPECTED_COMMIT" \
    --app "$FLY_APP_NAME" \
    --machine "$target_machine_id" \
    --expected-digest "$image_digest"
)
```

After either rollback path, complete the step 6 post-update verification: start
the machine if it stayed `stopped`, verify `GET /healthz`, confirm image
provenance with `fly image show "$MACHINE_ID" --app "$FLY_APP_NAME" --json`,
and inspect `fly logs --app "$FLY_APP_NAME" --no-tail`.

### Changing the machine

Edit `FLY_VM_SIZE`, `FLY_VM_MEMORY`, or `JOB_SERVER_IDLE_EXIT_MS` in
`.env.job-server.<environment>` and run `pnpm deploy:job-server <environment>`
again. Keep `--ha=false` (1 machine) so the scale-to-zero behavior and single
worker sizing stay consistent. After resizing, complete the step 6 post-update
verification (starting the machine if it stayed `stopped`, confirming machine
size and memory, checking `GET /healthz`, and inspecting `--no-tail` logs).
