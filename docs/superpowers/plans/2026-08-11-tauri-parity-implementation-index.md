# Tauri Desktop Parity Implementation Index

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the implemented Electrobun desktop shell with a runnable, tested, signed, updateable Tauri 2 application without implementing the future desktop roadmap.

**Architecture:** Keep the React/Vite renderer and its platform interfaces. Replace the Electrobun preload, Bun main process, native Node modules, and DOM-event transport with concrete Tauri commands backed by safe Rust services. SQLite and DuckDB use dedicated worker threads; credentials use native OS keychains; Rust owns desktop Supabase egress; installers and signed updates come from GitHub Releases.

**Tech Stack:** Tauri 2, Rust 2024, pnpm, Vite, React, Vitest, rusqlite, duckdb-rs, calamine, keyring, reqwest, Tokio, GitHub Actions

## Global Constraints

- This worktree is parity-only. Do not implement the mutation outbox, incremental sync, conflict resolution, tombstones, pull cursors, cross-device convergence, or the future desktop roadmap.
- Preserve web behavior. Desktop-specific changes must be behind the existing platform boundary or Tauri detection.
- Remove Bun and Electrobun from `apps/desktop`, its dependency graph, its tests, and active desktop documentation. The repo-level `.bun-version` and unrelated Bun applications are out of scope.
- Do not migrate unreleased Electrobun app data or keychain entries. Tauri starts with fresh application state.
- Support macOS Apple Silicon, macOS Intel, and Windows x64.
- Produce signed and notarized macOS DMGs, a signed Windows NSIS installer, and mandatory-signature automatic updates from GitHub Releases.
- Keep Rust free of application-authored `unsafe`. Use `#![forbid(unsafe_code)]` and follow `docs/rules/rust.md`.
- Do not shell out for credentials, write authentication FFI, add Stronghold, or persist access tokens.
- Rust must not emit English UI copy. IPC errors carry stable codes, translation keys or structured display data, retryability, and safe context.
- Follow red/green TDD. Every implementation task starts with a failing test or failing verification gate.
- Do not commit, push, publish, or create a pull request unless the user separately authorizes that Git action.

## Approved Design

Implementation is governed by `docs/superpowers/specs/2026-08-11-tauri-desktop-migration-design.md`. If a plan conflicts with that design, stop and resolve the conflict before coding.

The old Electrobun phase documents remain historical input. They are not implementation instructions for this worktree. Their future phases will be converted only after Tauri parity is accepted.

## Baseline Evidence

Before the port, these commands were green:

```bash
pnpm test:desktop
# 11 files, 80 tests passed

pnpm type-check:desktop
# exits 0

pnpm --filter @avandar/desktop test:integration
# 42 passed, 6 skipped, 0 failed
```

Preserve behavior represented by those tests, except for the approved replacements:

- Native Rust keyring instead of `/usr/bin/security` plus `Bun.spawn`
- Offline identity descriptor instead of a persisted cached access token
- `calamine` XLSX import instead of DuckDB runtime extension installation
- Raw Tauri IPC bytes instead of base64 blob transport
- Fresh Tauri application paths instead of Electrobun paths

## Execution Order

| Order | Plan                                                             | Exit gate                                                                                                                    |
| ----- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| 0     | `2026-08-11-tauri-parity-00-cross-platform-spike.md`             | Minimal Tauri shell, bundled DuckDB/Parquet, native keyring compile, platform signing, and signed update installation proven |
| 1     | `2026-08-11-tauri-parity-01-shell-and-ipc.md`                    | Tauri opens the React app, reports structured startup state, and has a tested typed command boundary                         |
| 2     | `2026-08-11-tauri-parity-02-native-data.md`                      | SQLite, snapshot insertion, DuckDB/imports, and dataset blobs reach contract parity                                          |
| 3     | `2026-08-11-tauri-parity-03-auth-and-server-api.md`              | Native keychain auth, offline relaunch, serialized refresh, and Rust server API egress work                                  |
| 4     | `2026-08-11-tauri-parity-04-renderer-cutover-and-removal.md`     | Renderer uses Tauri, the app runs end-to-end, and desktop Bun/Electrobun is gone                                             |
| 5     | `2026-08-11-tauri-parity-05-packaging-updates-and-acceptance.md` | Signed installers and GitHub Releases updates pass clean-machine acceptance                                                  |

Do not start a later plan until the prior exit gate is green. The cross-platform spike is a stop/go gate, not disposable exploratory code. Keep reusable scaffold, fixtures, and CI coverage.

## Stable Command Manifest

The eighteen ported business commands are:

```text
rdb_run
rdb_query
rdb_transaction
duckdb_run_raw_query
duckdb_load_parquet
duckdb_load_source
dataset_blob_put
dataset_blob_get
dataset_blob_delete
dataset_blob_exists
dataset_blob_list
dataset_blob_stat
auth_sign_in
auth_sign_out
auth_get_session
auth_refresh_if_needed
server_api_rpc
server_api_invoke_function
```

Shell-only commands may be added for startup readiness, source selection, update state, update download/install, restart, test readiness, and clean shutdown. They must not create a general SQL, filesystem, shell, credential, or HTTP escape hatch.

`dataset_select_source` is the approved safe replacement for accepting an arbitrary renderer-provided absolute path. It opens the native picker in Rust and returns an opaque, one-use selection identifier. `duckdb_load_source` accepts that identifier, not an arbitrary path.

## Cross-Plan Invariants

- `apps/desktop/src-tauri/src/lib.rs` is assembly only. Business logic lives in owned modules.
- SQLite and DuckDB connections never live behind a mutex held across `await`.
- Worker requests use bounded queues and one-shot replies.
- Dataset keys are normalized relative keys. Canonical paths are constructed in Rust.
- Blob `put` accepts a Tauri raw `Uint8Array` request; blob `get` returns `tauri::ipc::Response` bytes. No base64 wire format remains.
- Passwords and refresh tokens never cross back to the renderer. Access tokens are memory-only. The offline renderer session carries identity and mode, not an expired credential.
- One Rust session manager owns refresh token rotation. All authenticated Rust HTTP calls pass through it.
- Local service failures degrade the matching feature and appear in startup status. They do not prevent the window from opening.
- Update checks occur only after local startup and are non-fatal while offline.
- Runtime DuckDB extension installation is forbidden on implemented import paths.
- Production capabilities contain no remote web origin and grant no shell, filesystem, SQL, Stronghold, or unrestricted HTTP plugin.

## Verification at Every Checkpoint

Run the narrow tests named in each task, then run:

```bash
pnpm test:desktop
pnpm type-check:desktop
pnpm --filter @avandar/desktop exec cargo fmt --manifest-path src-tauri/Cargo.toml --check
pnpm --filter @avandar/desktop cargo:test
pnpm --filter @avandar/desktop cargo:clippy
git diff --check
```

Expected: all commands exit 0. Run only the targeted Playwright spec named by the current task, never the full E2E suite.

## Final Definition of Parity

- [ ] The React application opens in a Tauri window on all three targets.
- [ ] All eighteen business commands have request, response, error, and behavior parity tests.
- [ ] Fresh SQLite migrations and one-shot snapshot bootstrap work.
- [ ] CSV, XLSX, and Parquet imports work offline without runtime downloads.
- [ ] Dataset blob operations preserve atomicity and path confinement.
- [ ] Sign-in stores native credentials without shell commands, FFI, Stronghold, or persisted access tokens.
- [ ] A previously authenticated OS user can relaunch offline and use local data.
- [ ] Rust is the only desktop Supabase egress. Desktop-reachable cloud paths outside the approved native command surface return an explicit capability-unavailable result until a later plan designs their native replacement.
- [ ] Web platform tests and behavior remain green.
- [ ] No active desktop code, dependency, script, test, or documentation uses Bun or Electrobun.
- [ ] Signed installers and signed GitHub Releases updates pass acceptance.
- [ ] Future desktop implementation plans remain unimplemented.
