# Tauri Renderer Cutover and Bun Removal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cut the desktop renderer fully to Tauri, make the current application run through the new native services, and remove every Bun/Electrobun dependency and active reference from the desktop application.

**Architecture:** Existing platform interfaces and desktop adapters remain the renderer seam. Their transport becomes Tauri invoke, binary methods use raw IPC, startup readiness drives translated recovery UI, and Tauri title-bar attributes replace Electrobun drag classes. Once behavior tests pass, delete the entire Bun main/preload layer and simplify desktop tooling to pnpm, Node, Rust, and Tauri.

**Tech Stack:** React, Vite, Tauri frontend API, Vitest, Playwright, pnpm, Node, Rust

## Global Constraints

- Complete Plans 00 through 03 first.
- Preserve web behavior and the existing platform interfaces unless the approved tokenless auth or binary transport replacement requires a type change.
- Do not implement future sync UX or functionality.
- All new displayable text must use Lingui.
- Do not manually edit generated migrations or compiled Lingui `messages.ts` files.
- Delete only Electrobun/Bun desktop implementation after its replacement tests are green.
- Do not remove the repo-level `.bun-version` or change unrelated Bun packages.
- Do not commit or publish.

## File Map

Create:

- `src/components/DesktopStartupGate/DesktopStartupGate.tsx`
- `src/components/DesktopStartupGate/DesktopStartupGate.module.css`
- `src/components/DesktopStartupGate/DesktopStartupGate.test.tsx`
- `shared/platform/desktop/DesktopDatasetBlobStore.test.ts`
- `shared/platform/desktop/DesktopDuckDbClient.test.ts`
- `shared/RdbCrudClient/ipcSqliteTransport.test.ts`
- `scripts/check-desktop-runtime/main.ts`
- `scripts/check-desktop-runtime/main.test.ts`
- `tests/e2e/desktop-tauri-parity.spec.ts`

Modify:

- `shared/platform/ipc/client.ts`
- `shared/platform/ipc/client.test.ts`
- `shared/platform/ipc/contracts/AuthContracts.ts`
- `shared/platform/ipc/contracts/DatasetBlobContracts.ts`
- `shared/platform/ipc/contracts/DuckDbContracts.ts`
- `shared/platform/ipc/contracts/RdbContracts.ts`
- `shared/platform/ipc/contracts/ServerApiContracts.ts`
- `shared/platform/desktop/DesktopAuthProvider.ts`
- `shared/platform/desktop/DesktopDatasetBlobStore.ts`
- `shared/platform/desktop/DesktopDuckDbClient.ts`
- `shared/RdbCrudClient/ipcSqliteTransport.ts`
- `shared/ServerApiClient/createIpcServerApiClient.ts`
- `shared/platform/types/AuthProvider.types.ts`
- `shared/platform/types/DatasetBlobStore.types.ts`
- `shared/platform/types/DuckDbClient.types.ts`
- `shared/platform/types/interfaces.test.ts`
- `src/config/platform/PlatformProvider/PlatformProvider.tsx`
- `src/config/platform/PlatformProvider/PlatformProvider.test.tsx`
- `src/components/AppShell/AppShell.tsx`
- `src/components/AppShell/AppShell.module.css`
- `src/components/layouts/AuthLayout/index.tsx`
- `src/components/layouts/AuthLayout/index.test.tsx`
- `src/components/layouts/AppLayout/AppLayout.tsx`
- `src/components/layouts/AppLayout/AppLayout.module.css`
- `src/hooks/usePlatformInfo/useIsDesktopPlatform/*`
- `src/lib/offline/registerServiceWorker.ts`
- `apps/desktop/package.json`
- `apps/desktop/tsconfig.json`
- `apps/desktop/vitest.config.ts`
- `apps/desktop/.gitignore`
- `apps/desktop/README.md`
- `package.json`
- `pnpm-lock.yaml`
- `scripts/devDesktop.sh`
- `eslint.config.js`

Delete after replacement gates are green:

- `apps/desktop/electrobun.config.ts`
- `apps/desktop/main/`
- `apps/desktop/preload/`
- `apps/desktop/types/electrobun-deps.d.ts`
- Electrobun-only envelopes/bridges in shared code after all callers migrate

Keep:

- `apps/desktop/migrations/`
- `apps/desktop/scripts/gen-sqlite-migrations/`
- `apps/desktop/scripts/check-sqlite-migrations/`
- `apps/desktop/sync/`
- `.bun-version`

## Task 1: Port Every Renderer Adapter Test First

- [ ] Add Tauri `mockIPC` or mocked `@tauri-apps/api/core` tests for all eighteen commands. Assert exact command names, camel-case payload keys expected by Serde, response conversion, and structured failure conversion.
- [ ] For blob put/get, assert the payload is raw `Uint8Array` and the result is an array buffer. Assert no base64 encoder is called.
- [ ] Replace the desktop upload source variant with `{ kind: "native-file-picker" }`, while preserving `{ kind: "browser-file"; file: File }` for web. Desktop rejects browser files, web rejects the native picker variant, and no shared variant carries a filesystem path.
- [ ] For source import, assert the desktop adapter first requests `dataset_select_source` with the requested format, then sends only the opaque selection ID plus dataset ID and format to `duckdb_load_source`.
- [ ] Preserve the command response's empty `schema` array because that is the current adapter behavior. Do not add schema extraction in this parity worktree.
- [ ] Preserve the current explicit `runStructuredQuery` unsupported behavior. Do not implement the future shared query translator in this worktree.
- [ ] Run:

```bash
pnpm vitest run \
  shared/platform/desktop/DesktopAuthProvider.test.ts \
  shared/platform/desktop/DesktopDatasetBlobStore.test.ts \
  shared/platform/desktop/DesktopDuckDbClient.test.ts \
  shared/RdbCrudClient/ipcSqliteTransport.test.ts \
  shared/ServerApiClient/createIpcServerApiClient.test.ts
```

Expected RED: old Electrobun/base64/path behavior remains.

- [ ] Update the adapters to the final Tauri contracts.
- [ ] Re-run and confirm GREEN.

## Task 2: Wire Startup Readiness and Recovery UI

- [ ] Write component tests first for all-ready, SQLite unavailable, DuckDB unavailable, keychain unavailable, auth offline, retryable failure, and web platform bypass.
- [ ] Use translated titles, descriptions, and retry actions. Rust supplies only display keys and structured context.
- [ ] Confirm RED.
- [ ] Implement `DesktopStartupGate` and place it at the platform boundary so the window always renders while feature availability is explicit.
- [ ] Local readiness must not depend on auth network or updater connectivity.
- [ ] A retry calls only the relevant native startup retry command where implemented. Do not reload or delete user data as a generic recovery action.
- [ ] Confirm GREEN.

## Task 3: Replace Electrobun Title-Bar Integration

- [ ] Change AuthLayout and platform layout tests first to expect `data-tauri-drag-region` and no `electrobun-webkit-app-region-drag` class.
- [ ] Confirm RED.
- [ ] Apply `data-tauri-drag-region` only to empty drag surfaces. Interactive controls must not inherit it.
- [ ] Use CSS Modules for layout styling. Delete Electrobun-specific comments and class rules.
- [ ] Add a test that buttons inside the toolbar do not carry the drag attribute.
- [ ] Confirm GREEN.

## Task 4: Prevent Competing PWA Updates in Tauri

- [ ] Add tests first showing `registerOfflineServiceWorker` registers on production web and does nothing in Tauri.
- [ ] Confirm RED.
- [ ] Guard the PWA service worker through `isDesktop()`. Tauri updates are handled only by the native updater plan.
- [ ] Do not change web update behavior in this task.
- [ ] Confirm GREEN.

## Task 5: Run Targeted Renderer and User-Flow Tests

- [ ] Create `tests/e2e/desktop-tauri-parity.spec.ts` with a browser init script that provides deterministic Tauri invoke responses. Exercise through visible UI:
  - desktop platform selection
  - online sign-in response and app entry
  - offline-authenticated relaunch
  - local startup feature failure and translated recovery state
  - explicit offline server-operation error

- [ ] Do not call Supabase or a database directly from the assertions.
- [ ] The current renderer has no production UI call site for `DuckDbClient.loadFromUpload`. Keep import acceptance in the adapter tests, Rust integration tests, and packaged native verification. Do not invent a dataset-import screen merely to make this Playwright spec exercise it.
- [ ] Run only this spec:

```bash
pnpm test:e2e tests/e2e/desktop-tauri-parity.spec.ts
```

Expected GREEN within the repository's 45-second local timeout ceiling.

## Task 6: Convert Desktop Tooling to pnpm, Node, and Tauri

- [ ] Add tests for the final desktop package manifest before editing it. Assert:
  - scripts use Tauri, Vitest, TypeScript, Cargo, or Node-compatible runners
  - the root renderer package contains `@tauri-apps/api`, the desktop development dependencies contain the Tauri CLI, and the desktop importer contains no `electrobun`, native Node `duckdb`, or desktop `@supabase/supabase-js`
  - `engines` contains Node and no Bun
  - `types` contains no Bun types

- [ ] Confirm RED.
- [ ] Replace package scripts:

```json
{
  "dev": "tauri dev",
  "build": "tauri build",
  "test": "vitest run -c vitest.config.ts",
  "test:integration": "cargo test --manifest-path src-tauri/Cargo.toml",
  "type-check": "tsc --noEmit",
  "cargo:check": "cargo check --manifest-path src-tauri/Cargo.toml --all-targets",
  "cargo:fmt": "cargo fmt --manifest-path src-tauri/Cargo.toml --check",
  "cargo:test": "cargo test --manifest-path src-tauri/Cargo.toml",
  "cargo:clippy": "cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings"
}
```

- [ ] Update root scripts so `build:desktop` invokes the desktop Tauri build once, and add `desktop:check-runtime` to invoke `pnpm vite-script scripts/check-desktop-runtime/main.ts`. Tauri's `beforeBuildCommand` owns the root renderer build.
- [ ] Change migration scripts from `bun .../main.ts` to `pnpm vite-script .../main.ts`. The source already uses Node APIs.
- [ ] Rewrite `scripts/devDesktop.sh` to retain Vite reuse/start orchestration but launch `tauri dev`. Remove Electrobun and Bun assumptions.
- [ ] Update `tsconfig.json`, Vitest config, ESLint ignores/overrides, and `.gitignore` for `src-tauri/target`.
- [ ] Run `pnpm install` and inspect the `apps/desktop` lockfile importer.
- [ ] Confirm package tests GREEN.

## Task 7: Delete the Old Native Layer

- [ ] Run the complete Rust, adapter, and targeted E2E gates immediately before deletion.
- [ ] Delete the listed Electrobun config, `main`, `preload`, and type shim files.
- [ ] Delete shared Electrobun envelopes and bridge types only after `rg` confirms no caller remains.
- [ ] Do not delete generated migrations, migration tooling, or the current snapshot table manifest.
- [ ] Re-run the same test gates immediately after deletion. Expected: still GREEN.

## Task 8: Add and Pass the Desktop Runtime Validator

- [ ] Write `scripts/check-desktop-runtime/main.test.ts` first with fixtures that detect case-insensitive references to the retired runtime and shell framework in desktop dependencies, scripts, code, types, comments, and active desktop docs. Add negative fixtures for words such as `bundle` and unrelated repo packages.
- [ ] Confirm RED because the validator does not exist.
- [ ] Implement the validator outside `apps/desktop` so its own fixtures and source are not part of the runtime scan. Keep a zero-allowlist policy for these scopes:
  - all active files under `apps/desktop`, excluding `node_modules`, `src-tauri/target`, and generated SQL contents
  - `scripts/devDesktop.sh`
  - desktop-facing active code under `shared/platform`, `shared/RdbCrudClient`, and `shared/ServerApiClient`
  - desktop-facing comments in `packages/shared/clients/src/SqliteCrudClient`
  - the `apps/desktop` importer and dependency edges in `pnpm-lock.yaml`

- [ ] Historical and future roadmap material under `docs/superpowers/` is outside the active runtime scan and remains unchanged in this parity worktree. This is a scope boundary, not a per-file runtime allowlist.
- [ ] Run:

```bash
pnpm desktop:check-runtime
```

Expected GREEN with no allowlist for active desktop runtime code.

## Task 9: Rewrite Active Desktop Documentation

- [ ] Rewrite `apps/desktop/README.md` with Rust prerequisites, Windows prerequisites, macOS prerequisites, install, dev, tests, builds, app-data paths, output paths, keychain behavior, offline behavior, signing, and updates.
- [ ] State explicitly in the active desktop README that the future sync-engine plan will be converted only after Tauri parity acceptance. Do not edit, convert, or implement the existing future roadmap documents in this worktree.
- [ ] Search user-facing and saved prose for em dashes and replace them.

## Task 10: Full Cutover Verification

- [ ] Run:

```bash
pnpm install --frozen-lockfile
pnpm test:desktop
pnpm type-check:desktop
pnpm --filter @avandar/desktop test:integration
pnpm --filter @avandar/desktop exec cargo fmt --manifest-path src-tauri/Cargo.toml --check
pnpm --filter @avandar/desktop cargo:clippy
pnpm desktop:check-runtime
pnpm test:e2e tests/e2e/desktop-tauri-parity.spec.ts
pnpm build:desktop -- --debug
git diff --check
```

- [ ] Run Tauri locally with Bun unavailable on `PATH`. Generate/check migrations, run desktop tests, launch dev, and build the current-platform installer.
- [ ] Manually exercise sign-in, local RDB reads, DuckDB query, each import format, quit/relaunch offline, reconnection, server API, and sign-out.
- [ ] Confirm web platform tests remain green for every shared file changed.

## Exit Gate

This plan is complete when the app is runnable through Tauri, current desktop parity flows work, all Electrobun/Bun desktop code and dependencies are deleted, the desktop runtime validator is green, and future desktop phases remain untouched.

## Official References

- [Tauri frontend mocking](https://v2.tauri.app/develop/tests/mocking/)
- [Tauri window customization](https://v2.tauri.app/learn/window-customization/)
