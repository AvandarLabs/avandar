# Tauri Shell and IPC Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the existing React/Vite application open in Tauri with a secure, typed, observable command boundary and non-fatal structured startup readiness.

**Architecture:** Tauri owns application setup, paths, window, menu, state, and command registration. TypeScript replaces the Electrobun envelope transport with `invoke`. Rust commands return a stable serializable error shape. Local subsystems register readiness independently so the window can render recovery UI even when one native service fails.

**Tech Stack:** Tauri 2, Rust, `@tauri-apps/api/core`, Serde, thiserror, Vitest

## Global Constraints

- Complete Plan 00 first.
- Do not implement database, auth, network, or updater business logic in this plan. Use unavailable readiness entries until those services land.
- Do not grant shell, filesystem, SQL, HTTP, keychain, or Stronghold plugin permissions.
- Do not preserve the Electrobun request/reply envelope or DOM `CustomEvent` bridge.
- Do not delete Electrobun files until the renderer cutover plan proves parity.
- Do not commit or publish.

## File Map

Create:

- `apps/desktop/src-tauri/src/app/mod.rs`
- `apps/desktop/src-tauri/src/app/logging.rs`
- `apps/desktop/src-tauri/src/app/paths.rs`
- `apps/desktop/src-tauri/src/app/setup.rs`
- `apps/desktop/src-tauri/src/app/startup.rs`
- `apps/desktop/src-tauri/src/app/state.rs`
- `apps/desktop/src-tauri/src/commands/mod.rs`
- `apps/desktop/src-tauri/src/commands/startup.rs`
- `apps/desktop/src-tauri/src/error/mod.rs`
- `apps/desktop/src-tauri/src/error/ipc_error.rs`
- `apps/desktop/src-tauri/src/error/native_error.rs`
- `apps/desktop/src-tauri/tests/command_manifest.rs`
- `apps/desktop/src-tauri/tests/startup.rs`
- `shared/platform/ipc/commandManifest.ts`
- `shared/platform/ipc/commandManifest.test.ts`
- `shared/platform/ipc/tauriClient.test.ts`

Modify:

- `apps/desktop/src-tauri/src/lib.rs`
- `apps/desktop/src-tauri/src/main.rs`
- `apps/desktop/src-tauri/tauri.conf.json`
- `apps/desktop/src-tauri/capabilities/main.json`
- `shared/platform/ipc/client.ts`
- `shared/platform/ipc/client.test.ts`
- `shared/platform/ipc/contracts.test.ts`
- `shared/platform/ipc/contracts/AuthContracts.ts`
- `shared/platform/ipc/contracts/DatasetBlobContracts.ts`
- `shared/platform/ipc/contracts/DuckDbContracts.ts`
- `shared/platform/ipc/contracts/RdbContracts.ts`
- `shared/platform/ipc/contracts/ServerApiContracts.ts`
- `shared/platform/isDesktop.ts`
- `shared/platform/isDesktop.test.ts`

## Required Interfaces

Rust startup state:

```rust
#[derive(Clone, Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StartupStatus {
    pub sqlite: ServiceReadiness,
    pub duckdb: ServiceReadiness,
    pub dataset_blobs: ServiceReadiness,
    pub keychain: ServiceReadiness,
    pub auth: AuthReadiness,
    pub is_local_ready: bool,
}

#[derive(Clone, Debug, serde::Serialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum ServiceReadiness {
    Ready,
    Unavailable { error: IpcError },
    Starting,
}

#[derive(Clone, Debug, serde::Serialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum AuthReadiness {
    Starting,
    Unavailable { error: IpcError },
    Ready { state: AuthStateName },
}

#[derive(Clone, Copy, Debug, serde::Serialize)]
#[serde(rename_all = "snake_case")]
pub enum AuthStateName {
    SignedOut,
    Refreshing,
    Online,
    OfflineAuthenticated,
}
```

Stable IPC error:

```rust
#[derive(Clone, Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct IpcError {
    pub code: ErrorCode,
    pub display_key: &'static str,
    pub is_retryable: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub context: Option<serde_json::Value>,
}
```

TypeScript transport:

```ts
export async function callIpc<TRequest, TResponse>(
  contract: IpcContract<TRequest, TResponse>,
  request: TRequest,
): Promise<TResponse>;
```

`callIpc` calls `invoke(contract.name, request)` and converts rejected structured values to a typed `DesktopIpcError`. It does not generate request IDs, subscribe to one-shot events, or wrap requests in a generic envelope.

## Task 1: Freeze the Command Manifest

- [ ] Change `shared/platform/ipc/contracts.test.ts` first so all eighteen contract names expect the snake-case names in the implementation index.
- [ ] Add `commandManifest.test.ts` that compares the ordered exported TypeScript manifest to the eighteen exact names and rejects duplicates.
- [ ] Run:

```bash
pnpm vitest run shared/platform/ipc/contracts.test.ts shared/platform/ipc/commandManifest.test.ts
```

Expected RED: the old dotted Electrobun names fail.

- [ ] Change only the contract names, not their request/response types yet.
- [ ] Export `DESKTOP_BUSINESS_COMMANDS` as a readonly tuple.
- [ ] Add a Rust manifest constant with the same names and an integration test that parses the TypeScript manifest source or a shared JSON fixture and asserts exact set equality.
- [ ] Include shell command names in a separate manifest so business parity cannot be inflated by shell helpers.
- [ ] Re-run the tests and confirm GREEN.

## Task 2: Replace the Renderer Transport

- [ ] Rewrite `shared/platform/ipc/client.test.ts` first using `vi.mock("@tauri-apps/api/core")`. Cover successful invoke, structured rejection, malformed rejection, request payload preservation, and missing Tauri runtime.
- [ ] Run the test and confirm RED against the Electrobun bridge.
- [ ] Replace the transport internals with `@tauri-apps/api/core` `invoke`.
- [ ] Keep the public `IpcContract` generic so existing desktop adapters remain typed.
- [ ] Delete envelope-specific behavior from the client, but leave envelope source files until Plan 04 so the old shell can still be compared during porting.
- [ ] Map malformed failures to `internal` with display key `desktop.error.internal`; do not expose raw Rust, SQL, filesystem, or HTTP details.
- [ ] Re-run the focused tests and confirm GREEN.

## Task 3: Detect Tauri Without Electrobun Globals

- [ ] Replace `isDesktop` tests first. Cover Tauri's official `isTauri()` result, an absent Tauri runtime, and the existing dataset marker only as a temporary compatibility fallback.
- [ ] Confirm RED because detection still checks `window.__AVA_PLATFORM__` and `globalThis.electrobun`.
- [ ] Implement detection through the official Tauri core API. Keep the HTML dataset marker for reactive UI only; Tauri setup will set it before React boot.
- [ ] Remove the Electrobun global from the `isDesktop` implementation and comments.
- [ ] Ensure web tests can mock Tauri without importing native runtime state.
- [ ] Run:

```bash
pnpm vitest run shared/platform/isDesktop.test.ts src/hooks/usePlatformInfo/useIsDesktopPlatform/useIsDesktopPlatform.test.tsx
```

Expected GREEN.

## Task 4: Implement Structured Errors and Redaction

- [ ] Write Rust tests first for every error category in the design: validation, offline, auth required, session expired, SQLite, DuckDB, filesystem, keychain, network, update, and internal.
- [ ] Add sentinel password, access token, refresh token, authorization header, SQL binding, and dataset content values. Assert none appears in serialized errors or formatted logs.
- [ ] Confirm RED against missing error modules.
- [ ] Implement `NativeError` for internal causality and `IpcError` for serialization. Conversions must discard sensitive detail and preserve subsystem plus operation only when safe.
- [ ] Initialize the pinned Rust log plugin in `app/logging.rs` with a file target under the app log directory and redaction-aware structured fields. Production logs must not include request or response bodies, SQL bindings, user data, dataset contents, or keychain payloads.
- [ ] Test log rotation and a write failure. Logging failure updates diagnostics but does not prevent the window from opening.
- [ ] Never use `anyhow::Error` as a command return type and never serialize `Display` output from arbitrary dependencies.
- [ ] Run:

```bash
pnpm --filter @avandar/desktop cargo:test error
```

Expected GREEN with all sentinel redaction assertions passing.

## Task 5: Implement App Paths and Startup Registry

- [ ] Write path tests using temporary roots. Assert the final layout:

```text
app_data_dir/
  metadata.sqlite
  duckdb/ava.duckdb
  blobs/
  logs/
```

- [ ] Test that path creation errors become a readiness entry and do not abort `setup`.
- [ ] Write startup tests that independently mark services ready/unavailable, represent all four auth states, compute `isLocalReady` without requiring auth or network, and preserve failures without replacing them with later generic errors.
- [ ] Confirm RED.
- [ ] Implement `AppPaths` from Tauri's app path resolver and `StartupRegistry` behind a short-lived synchronization primitive. Do not store database connections in it.
- [ ] Add `desktop_startup_status` as a concrete command.
- [ ] Confirm GREEN.

## Task 6: Assemble the Window and Menu

- [ ] Add tests for Tauri configuration values: one main window, minimum supported dimensions, bundled content, production remote URL absence, and product identifier.
- [ ] Implement setup so the main window always opens. Failed service initialization must update startup readiness and continue.
- [ ] Set `document.documentElement.dataset.avaPlatform = "desktop"` through a Tauri initialization script available before renderer code executes.
- [ ] Port only the current application menu behavior from `apps/desktop/main/menu/setupApplicationMenu.ts`. Use native Tauri menu APIs and platform conventions.
- [ ] Add a clean shutdown hook scaffold that later worker handles can join with a bounded timeout.
- [ ] Until Plan 04 rewrites `scripts/devDesktop.sh`, do not run `pnpm dev:desktop` because it still starts the old shell. Start the existing root development environment in one terminal and invoke Tauri directly in another:

```bash
pnpm dev
pnpm dotenv -e .env.development -- pnpm --filter @avandar/desktop tauri dev
```

Expected: Tauri opens the Vite app and the UI selects desktop platform adapters. Native business commands may still report structured unavailable errors.

## Task 7: Lock Down Capabilities

- [ ] Add a fixture test that parses production capability JSON.
- [ ] Assert only the main bundled window is included, no production `remote.urls` exists, and no shell, filesystem, SQL, Stronghold, or unrestricted HTTP permission occurs.
- [ ] Keep dev localhost admission in a separate development-only capability/config file if Tauri requires it. Assert it cannot be selected in release builds.
- [ ] Run the capability test and inspect generated schemas where applicable.

## Task 8: Plan Verification

- [ ] Run:

```bash
pnpm vitest run shared/platform/ipc shared/platform/isDesktop.test.ts
pnpm --filter @avandar/desktop exec cargo fmt --manifest-path src-tauri/Cargo.toml --check
pnpm --filter @avandar/desktop cargo:test
pnpm --filter @avandar/desktop cargo:clippy
pnpm type-check:desktop
pnpm --filter @avandar/desktop exec tauri build --debug --no-bundle
git diff --check
```

- [ ] Run `pnpm test:frontend` only if changes outside the focused files require the broader renderer check.
- [ ] Inspect the window manually: content loads, desktop marker exists before platform selection, menu works, and simulated startup failures render the shell rather than closing it.

## Exit Gate

This plan is complete when the React app runs inside Tauri, the renderer transport uses concrete Tauri invokes, command sets match, startup status is structured and non-fatal, and capabilities expose no general privileged API.

## Official References

- [Tauri commands](https://v2.tauri.app/develop/calling-rust/)
- [Tauri capabilities](https://v2.tauri.app/security/capabilities/)
- [Tauri frontend mocking](https://v2.tauri.app/develop/tests/mocking/)
