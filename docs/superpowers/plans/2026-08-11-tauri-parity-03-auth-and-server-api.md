# Tauri Authentication and Server API Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Bun keychain shellout and cached-access-token workaround with native Rust authentication that supports safe offline relaunch, serialized refresh, snapshot bootstrap, and authenticated server API calls.

**Architecture:** A bounded Rust authentication actor owns session state, refresh rotation, and the sole in-memory access token. One versioned credential record in the native OS keychain holds the refresh token plus a minimal offline identity descriptor. A typed reqwest transport classifies definitive and transient Supabase failures. Server API and snapshot callers acquire valid tokens only through the actor.

**Tech Stack:** Rust, keyring 3.6.3, reqwest, Tokio, Serde, mock HTTP server, Tauri commands

## Global Constraints

- Complete Plans 00 through 02 first.
- Do not port `/usr/bin/security`, `Bun.spawn`, fake spawners, exit-code parsing, `cmdkey`, PowerShell, FFI, Stronghold, or the cached access-token record.
- Never persist access tokens or passwords. Never return access or refresh tokens to the renderer.
- Do not add auth methods beyond currently implemented password sign-in.
- Do not implement offline mutation queues or speculative synchronization.
- Supabase network failure must not block local startup.
- Do not commit or publish.

## File Map

Create:

- `apps/desktop/src-tauri/src/keychain/mod.rs`
- `apps/desktop/src-tauri/src/keychain/native.rs`
- `apps/desktop/src-tauri/src/keychain/store.rs`
- `apps/desktop/src-tauri/src/auth/mod.rs`
- `apps/desktop/src-tauri/src/auth/client.rs`
- `apps/desktop/src-tauri/src/auth/credential.rs`
- `apps/desktop/src-tauri/src/auth/error.rs`
- `apps/desktop/src-tauri/src/auth/session.rs`
- `apps/desktop/src-tauri/src/auth/token_claims.rs`
- `apps/desktop/src-tauri/src/auth/manager/mod.rs`
- `apps/desktop/src-tauri/src/auth/manager/handle.rs`
- `apps/desktop/src-tauri/src/auth/manager/message.rs`
- `apps/desktop/src-tauri/src/auth/manager/state.rs`
- `apps/desktop/src-tauri/src/server_api/mod.rs`
- `apps/desktop/src-tauri/src/server_api/client.rs`
- `apps/desktop/src-tauri/src/server_api/function_url.rs`
- `apps/desktop/src-tauri/src/server_api/request.rs`
- `apps/desktop/src-tauri/src/server_api/response.rs`
- `apps/desktop/src-tauri/src/snapshot/pull.rs`
- `apps/desktop/src-tauri/src/commands/auth.rs`
- `apps/desktop/src-tauri/src/commands/server_api.rs`
- `apps/desktop/src-tauri/tests/auth_parity.rs`
- `apps/desktop/src-tauri/tests/keychain_parity.rs`
- `apps/desktop/src-tauri/tests/server_api_parity.rs`
- `apps/desktop/src-tauri/tests/offline_relaunch.rs`
- `shared/platform/desktop/DesktopAuthProvider.test.ts`
- `shared/platform/errors/DesktopCapabilityUnavailableError.ts`
- `shared/platform/errors/DesktopCapabilityUnavailableError.test.ts`
- `shared/ServerApiClient/createIpcServerApiClient.test.ts`
- `src/config/platform/createWebAuthProvider.test.ts`
- `src/config/platform/desktopSupabaseEgress.test.ts`
- `scripts/check-desktop-supabase-egress/main.ts`
- `scripts/check-desktop-supabase-egress/main.test.ts`

Modify:

- `apps/desktop/src-tauri/src/app/setup.rs`
- `apps/desktop/src-tauri/src/app/state.rs`
- `apps/desktop/src-tauri/src/app/startup.rs`
- `apps/desktop/src-tauri/src/commands/mod.rs`
- `apps/desktop/src-tauri/src/lib.rs`
- `shared/platform/types/AuthProvider.types.ts`
- `shared/platform/types/interfaces.test.ts`
- `shared/platform/ipc/contracts/AuthContracts.ts`
- `shared/platform/ipc/contracts/ServerApiContracts.ts`
- `shared/platform/desktop/DesktopAuthProvider.ts`
- `shared/ServerApiClient/createIpcServerApiClient.ts`
- `shared/ServerApiClient/ServerApiSessionRefresher.ts`
- `src/clients/AuthClient/AuthClient.ts`
- `src/clients/AuthClient/AuthClient.test.ts`
- `src/config/platform/createWebAuthProvider.ts`
- `shared/RdbCrudClient/createRdbCrudClient.ts`
- `shared/RdbCrudClient/createRdbCrudClient.test.ts`
- `packages/shared/clients/src/SqliteCrudClient/createSqliteCrudClient.ts`
- `packages/shared/clients/src/SqliteCrudClient/createSqliteCrudClient.test.ts`
- `src/clients/UserClient.ts`
- `src/clients/datasets/DatasetClient.ts`
- `src/clients/permissions/PermissionsClient.ts`
- `src/clients/permissions/ResourceShareClient.ts`
- `src/clients/permissions/ResourceShareClient.test.ts`
- `src/clients/storage/DatasetParquetStorageClient/DatasetParquetStorageClient.ts`
- `src/clients/storage/DatasetParquetStorageClient/startDatasetUpload.ts`
- `src/clients/storage/PublicDatasetParquetStorageClient/PublicDatasetParquetStorageClient.ts`
- `src/components/AppErrorBoundary/SessionRecovery/SessionRecovery.ts`
- `src/db/dexie/AvaDexie.ts`
- `src/db/dexie/dexieVersions/dexieVersions.ts`
- `src/hooks/auth/useAuth.ts`
- `src/lib/analytics/AnalyticsClient.ts`

Reference without editing until Plan 04 deletion:

- `apps/desktop/main/ipc/registerAuthHandlers/registerAuthHandlers.ts`
- `apps/desktop/main/ipc/registerServerApiHandlers/registerServerApiHandlers.ts`
- `apps/desktop/main/services/createKeychain/createKeychain.ts`

## Renderer-Safe Session Contract

Replace the token-bearing platform session with:

```ts
export type Session = Readonly<{
  userId: string;
  email: string;
  sessionId: string; // UUID
  lastOnlineAuthenticationAt: number; // epoch milliseconds
  mode: "online" | "offline_authenticated";
}>;
```

Rust uses corresponding Serde types. The native state machine is `signed_out`, `refreshing`, `online`, or `offline_authenticated`. `refreshing` is visible through startup/auth status but is not returned as an authenticated `Session`.

For temporary compatibility, `AuthClient` may synthesize the Supabase-shaped object required by existing UI types, but its desktop `access_token` and `refresh_token` must be empty strings. No desktop network request may depend on that synthesized object.

The exact command wire contracts are:

```ts
type AuthStateName =
  | "signed_out"
  | "refreshing"
  | "online"
  | "offline_authenticated";

type AuthSignInRequest = { email: string; password: string };
type AuthSignInResponse = { session: Session };
type AuthSignOutRequest = Record<string, never>;
type AuthSignOutResponse = { ok: true };
type AuthGetSessionRequest = Record<string, never>;
type AuthGetSessionResponse = {
  state: Exclude<AuthStateName, "refreshing">;
  session: Session | null;
};
type AuthRefreshRequest = Record<string, never>;
type AuthRefreshResponse = {
  refreshed: boolean;
  state: Exclude<AuthStateName, "refreshing">;
  session: Session | null;
};
```

Commands wait for an in-progress refresh rather than returning `refreshing`. Sign-out always returns local success after memory and keychain clear; remote revocation failure is redacted diagnostic state, not a sign-out failure. Timestamps use epoch milliseconds and `sessionId` must parse as UUID.

Rust emits the narrow Tauri event `desktop_auth_state_changed` after sign-in, sign-out, successful reconnect/refresh, definitive rejection, or offline transition. Its payload is the same `{ state, session }` shape as `auth_get_session`. `DesktopAuthProvider` validates this payload and notifies listeners. The event carries no credential.

## Credential Record

Use one keychain service/account entry with versioned JSON:

```rust
#[derive(Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CredentialRecord {
    pub format_version: u8,
    pub refresh_token: SecretString,
    pub user_id: String,
    pub email: String,
    pub session_id: String,
    pub last_online_authentication_at: i64,
}
```

`SecretString` must have a redacted `Debug`. If adding a secrecy crate creates avoidable complexity, implement a small private newtype with no `Display`, redacted `Debug`, and an explicit `expose_for_request` method scoped to the auth client.

## Task 1: Lock the Tokenless Contract

- [ ] Change TypeScript tests first to expect `offline_authenticated`, `sessionId`, and `lastOnlineAuthenticationAt`, and to reject `accessToken` plus `accessTokenExpiresAt` on desktop command responses.
- [ ] Add Rust serialization tests with sentinel access and refresh tokens. Assert neither appears in renderer session JSON, command errors, logs, or `Debug` output.
- [ ] Run:

```bash
pnpm vitest run shared/platform/desktop/DesktopAuthProvider.test.ts src/clients/AuthClient/AuthClient.test.ts
pnpm --filter @avandar/desktop cargo:test auth_parity renderer_session
```

Expected RED: current contracts expose access tokens and use `offline-cached`.

- [ ] Update the platform session and auth command types.
- [ ] Update `createWebAuthProvider.ts` and the shared interface tests to construct the same tokenless platform session while leaving the web `AuthClient` Supabase session behavior unchanged.
- [ ] Update the desktop Supabase compatibility conversion to empty credential strings.
- [ ] Reset `isManuallySignedOut` after successful desktop sign-in, matching web behavior.
- [ ] Confirm GREEN.

## Task 2: Implement Native Credential Storage

- [ ] Port useful behavior from the old keychain tests, not their subprocess implementation. Test absent, set, get, replace, delete, idempotent delete, corrupt JSON, Unicode, locked/unavailable backend, and sentinel redaction.
- [ ] Add a fake `CredentialBackend` for hermetic tests and retain the Plan 00 environment-gated real macOS/Windows round trip.
- [ ] Confirm RED.
- [ ] Implement the backend through the safe `keyring::Entry` API. Use fresh service/account identifiers; no legacy migration is needed.
- [ ] Write the complete record with one replacement call. Access token fields must not exist in the record type.
- [ ] Confirm GREEN.

## Task 3: Implement Typed Supabase Auth HTTP

- [ ] Start a local mock HTTP server in tests. Cover password exchange, refresh exchange, refresh token rotation, remote sign-out, exact `apikey` and content-type headers, malformed JSON, missing user/session fields, timeout, DNS/connect failure abstraction, 429, 5xx, and stable Supabase error codes.
- [ ] Classify definitive rejection separately from transient unavailability. Definitive examples include `refresh_token_already_used`, `refresh_token_not_found`, `session_expired`, and `session_not_found`. Transient examples include timeouts, connection failure, 429, 5xx, `request_timeout`, and degraded-service responses.
- [ ] Do not classify by English message text.
- [ ] Add a token-claim test that extracts `session_id` and matches the token subject to the returned user ID. The claim is metadata only, never offline authorization.
- [ ] Confirm RED.
- [ ] Implement `auth/client.rs`, error parsing, and token claim extraction through the shared Rust `reqwest::Client`.
- [ ] Errors keep status and stable safe code internally but never serialize response bodies or secrets.
- [ ] Confirm GREEN.

## Task 4: Implement the Serialized Auth Manager

- [ ] Write actor tests first for empty launch, online restore, offline restore, definitive rejected restore, sign-in overwrite, one-minute refresh threshold, sign-out, remote revocation failure, and corrupt credential.
- [ ] Add concurrency tests: N simultaneous refresh requests cause one HTTP exchange; N simultaneous 401 reports for token generation N cause one refresh; later callers reuse generation N+1.
- [ ] Add a persistence-order test: the rotated credential record must be stored before any waiting caller receives the new token.
- [ ] Confirm RED.
- [ ] Implement a bounded actor queue plus one-shot replies. The actor owns the access token and expiry in memory, token generation, native session state, and all keychain changes.
- [ ] Startup behavior:
  1. No record: `signed_out`.
  2. Refresh succeeds: persist rotation, enter `online`.
  3. Transient refresh failure: retain descriptor, enter `offline_authenticated`.
  4. Definitive rejection: delete record, enter `signed_out`.

- [ ] `acquire_access_token` returns explicit offline or auth-required errors. It may refresh once before returning a token.
- [ ] Sign-out clears memory and keychain first, then attempts remote revocation only when online. Remote failure does not restore local credentials.
- [ ] Confirm GREEN.

## Task 5: Expose Four Auth Commands

- [ ] Add Tauri-mocked TypeScript tests for sign in, sign out, get session, refresh, auth change notification, structured offline state, and errors.
- [ ] Register `auth_sign_in`, `auth_sign_out`, `auth_get_session`, and `auth_refresh_if_needed` as thin adapters to the manager.
- [ ] Restore auth during setup without delaying window creation. Readiness shows `starting` until the actor returns a state.
- [ ] Do not place passwords in tracing fields, errors, or debug structures.
- [ ] Subscribe once to `desktop_auth_state_changed`, validate its payload, and update `DesktopAuthProvider` listeners when Rust reconnects or rejects a session without a renderer-initiated auth command.
- [ ] Confirm the command manifest remains exact.

## Task 6: Implement Rust Server API Parity

- [ ] Port and strengthen tests for RPC and Edge Functions. Cover:
  - fixed configured Supabase base URL
  - encoded RPC name
  - `:pathParam` substitution and missing parameters
  - array query parameters joined with semicolons
  - GET, POST, PUT, PATCH, and DELETE only
  - request body serialized exactly once
  - empty success body
  - JSON success body
  - non-JSON error body
  - signed-out and offline errors
  - Authorization and apikey headers
  - one refresh and one retry after 401
  - repeated 401 becomes session-expired
  - concurrent 401s use one refresh
  - response-body and token redaction

- [ ] Confirm RED.
- [ ] Implement the two server API commands with Rust-owned reqwest calls and tokens acquired from the auth manager.
- [ ] Never accept a base URL, arbitrary headers, or authorization value from the renderer.
- [ ] Parse the body only after capturing status and content presence. Do not leak raw server bodies through IPC errors.
- [ ] Keep `ServerApiSessionRefresher` browser-only. Desktop 401 handling belongs entirely in Rust.
- [ ] Confirm GREEN.

## Task 7: Complete Snapshot Pull Orchestration

- [ ] Add mock-server tests for 1,000-row pagination, sequential table requests, bearer and apikey headers, non-fatal startup failure, post-sign-in trigger, and resumable idempotent insertion.
- [ ] Implement `SnapshotSource` over the shared reqwest client and auth manager.
- [ ] Trigger bootstrap after successful online sign-in or online startup restore. Remove any need for `AVA_DEV_ACCESS_TOKEN`.
- [ ] A snapshot error updates diagnostics but does not fail sign-in or local startup.
- [ ] Do not add incremental pull, cursors, or queueing.

## Task 8: Eliminate Direct Renderer Supabase Egress

- [ ] Add a source/bundle audit test before changing behavior. It must inventory desktop-reachable use of `AvaSupabase`, Supabase JS, browser `fetch` to Supabase, Uppy/TUS, and `ServerApiSessionRefresher` across every file listed in this plan.
- [ ] Route current RPC and Edge Function calls through the two native server API commands.
- [ ] Keep browser behavior unchanged.
- [ ] Guard password reset/update/register, dataset Storage/TUS, public Storage, UserClient direct queries, permission/resource-share clients, analytics, Dexie network upgrades, RDB Supabase escape hatches, and browser session recovery when `isDesktop()` is true. Return `DesktopCapabilityUnavailableError` with a stable code and translation key at the call boundary; do not initialize a Supabase client merely by importing these modules in Tauri.
- [ ] Change `createRdbCrudClient` so it checks the platform before constructing `AvaSupabase.db()`. The desktop SQLite client must not receive a Supabase handle, and its custom query/mutation escape hatches must fail explicitly rather than reaching the network.
- [ ] Add focused tests for every guarded file or client group. Assert its web branch still calls Supabase and its desktop branch returns capability-unavailable without calling Supabase, browser fetch, Uppy, or TUS.
- [ ] If a targeted current desktop parity test proves one of these paths is required for an already implemented Electrobun native flow, stop and amend the approved command manifest before adding a privileged operation. Do not silently expose an access token or general HTTP capability.
- [ ] Confirm the source and built-renderer audits have no desktop-reachable direct Supabase egress.

## Task 9: Offline Relaunch Integration Test

- [ ] Write the end-to-end native test first:
  1. Sign in against the mock server.
  2. Verify one credential record exists and contains no access token.
  3. Populate local SQLite and DuckDB data.
  4. Shut down cleanly.
  5. Restart with the mock server unreachable.
  6. Assert `offline_authenticated` identity is restored.
  7. Run local RDB and DuckDB operations successfully.
  8. Assert server API returns an offline error without clearing the keychain record.
  9. Restore the server and assert the first network call refreshes once and succeeds.
  10. Sign out and assert the credential record is gone.

- [ ] Confirm RED before orchestration is complete, then GREEN.

## Task 10: Authentication Verification

- [ ] Run:

```bash
pnpm --filter @avandar/desktop cargo:test keychain_parity
pnpm --filter @avandar/desktop cargo:test auth_parity
pnpm --filter @avandar/desktop cargo:test server_api_parity
pnpm --filter @avandar/desktop cargo:test offline_relaunch
pnpm --filter @avandar/desktop exec cargo fmt --manifest-path src-tauri/Cargo.toml --check
pnpm --filter @avandar/desktop cargo:clippy
pnpm test:desktop
pnpm type-check:desktop
git diff --check
```

- [ ] Run the native keychain integration test on one macOS target and Windows x64 with explicit opt-in.
- [ ] Search active desktop authentication code:

```bash
rg -n "/usr/bin/security|Bun\.spawn|cmdkey|PowerShell|Stronghold|supabase-cached-session|AVA_DEV_ACCESS_TOKEN|accessToken" \
  apps/desktop/src-tauri shared/platform/desktop
```

Expected: no old workaround, cached token, or renderer token field. Internal Rust access-token state may appear only inside `auth/` and authenticated HTTP call sites and must be redacted.

## Exit Gate

This plan is complete when auth works online, previously authenticated users relaunch locally while offline, rejected sessions are cleared, concurrent refresh is single-flight, access tokens are memory-only, the renderer receives no token, server API retries safely, and no shellout/FFI/Stronghold workaround remains.

## Official References

- [Supabase sessions](https://supabase.com/docs/guides/auth/sessions)
- [Supabase Auth error codes](https://supabase.com/docs/guides/auth/debugging/error-codes)
- [Rust keyring](https://docs.rs/keyring/3.6.3/keyring/)
