# Tauri Cross-Platform Spike Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Establish a reusable Tauri 2 scaffold and prove the high-risk native, packaging, and update assumptions on macOS Apple Silicon, macOS Intel, and Windows x64 before porting business services.

**Architecture:** Add the final desktop Rust crate and minimal Tauri shell. Compile a bundled DuckDB Parquet probe and native keyring backend on every target. Add CI that builds the target matrix and validates Tauri updater artifacts. Keep the spike code as the foundation for later plans.

**Tech Stack:** Tauri 2.11, Rust 2024, duckdb-rs 1.4.1, keyring 3.6.3, rusqlite 0.40, calamine 0.35, reqwest 0.13, Tokio, pnpm, GitHub Actions

## Global Constraints

- Follow the index at `docs/superpowers/plans/2026-08-11-tauri-parity-implementation-index.md`.
- Do not delete Electrobun yet. This plan proves the replacement before cutover.
- Do not add application-authored unsafe code, a sidecar, Stronghold, shell credentials, or runtime DuckDB extension downloads.
- Keep `edition = "2024"`, `rust-version = "1.85"`, and `[lints.rust] unsafe_code = "forbid"`.
- Pin `keyring = "=3.6.3"`; keyring 4 requires a newer MSRV than the crate policy.
- Pin `duckdb = "=1.4.1"` with bundled and Parquet support; do not silently upgrade during the spike.
- Do not commit or publish.
- Protected GitHub environments, rules, variables, and secrets are operator-owned. Before Task 5, print the exact required configuration and stop for the user to create it and approve a Windows signing provider.

## File Map

Create:

- `apps/desktop/src-tauri/Cargo.toml`
- `apps/desktop/src-tauri/Cargo.lock`
- `apps/desktop/src-tauri/build.rs`
- `apps/desktop/src-tauri/tauri.conf.json`
- `apps/desktop/src-tauri/capabilities/main.json`
- `apps/desktop/src-tauri/icons/` using the existing Avandar app artwork
- `apps/desktop/src-tauri/src/main.rs`
- `apps/desktop/src-tauri/src/lib.rs`
- `apps/desktop/src-tauri/src/spike/mod.rs`
- `apps/desktop/src-tauri/src/spike/duckdb.rs`
- `apps/desktop/src-tauri/src/spike/keychain.rs`
- `apps/desktop/src-tauri/tests/cross_platform_spike.rs`
- `apps/desktop/scripts/validate-tauri-scaffold/__tests__/tauriScaffold.test.ts`
- `.github/workflows/desktop-tauri-spike.yaml`

Modify:

- `apps/desktop/package.json`
- `package.json`
- `pnpm-lock.yaml`

Do not modify the React renderer or delete `apps/desktop/main/` in this plan.

## Required Dependency Shape

`apps/desktop/src-tauri/Cargo.toml` must establish these constraints:

```toml
[package]
name = "avandar-desktop"
edition = "2024"
rust-version = "1.85"

[lints.rust]
unsafe_code = "forbid"

[dependencies]
base64 = "=0.22.1"
atomic-write-file = "=0.3.1"
calamine = { version = "=0.35.0", features = ["dates"] }
crossbeam-channel = "=0.5.15"
duckdb = { version = "=1.4.1", features = ["bundled", "parquet"] }
reqwest = { version = "=0.13.4", default-features = false, features = ["json", "rustls"] }
rusqlite = { version = "=0.40.0", features = ["bundled"] }
serde = { version = "=1.0.229", features = ["derive"] }
serde_json = "=1.0.145"
tauri = { version = "=2.11.5" }
tauri-plugin-dialog = "=2.7.2"
tauri-plugin-log = "=2.9.0"
tauri-plugin-process = "=2.3.1"
tauri-plugin-updater = "=2.10.1"
thiserror = "=2.0.20"
tokio = { version = "=1.53.1", features = ["macros", "rt-multi-thread", "sync"] }
uuid = { version = "=1.24.0", features = ["rng", "serde", "v4"] }

[target.'cfg(target_os = "macos")'.dependencies]
keyring = { version = "=3.6.3", default-features = false, features = ["apple-native"] }

[target.'cfg(target_os = "windows")'.dependencies]
keyring = { version = "=3.6.3", default-features = false, features = ["windows-native"] }

[build-dependencies]
tauri-build = { version = "=2.6.3" }

[dev-dependencies]
tempfile = "=3.27.0"
wiremock = "=0.6.5"
```

If Cargo reports a feature-name mismatch, verify the pinned crate metadata and adjust only the feature spelling. Do not change the pinned major versions or MSRV without updating the approved design.

## Task 1: Scaffold the Final Tauri Crate

- [x] Add `apps/desktop/scripts/validate-tauri-scaffold/__tests__/tauriScaffold.test.ts`. It must assert that `src-tauri/tauri.conf.json` and `Cargo.toml` exist and that the desktop package exposes the exact Tauri CLI scripts listed below.
- [x] Run `pnpm exec vitest run apps/desktop/scripts/validate-tauri-scaffold/__tests__/tauriScaffold.test.ts` from the repository root.
- [x] Run the focused test and confirm it fails because the scaffold does not exist.
- [x] Add `@tauri-apps/api = 2.11.1` to the root package because renderer source under `shared/` resolves dependencies from the root workspace. Add `@tauri-apps/cli = 2.11.4` to the desktop package's development dependencies. Add desktop scripts:

```json
{
  "tauri": "tauri",
  "cargo:check": "cargo check --manifest-path src-tauri/Cargo.toml --all-targets",
  "cargo:fmt": "cargo fmt --manifest-path src-tauri/Cargo.toml --check",
  "cargo:test": "cargo test --manifest-path src-tauri/Cargo.toml",
  "cargo:clippy": "cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings"
}
```

- [x] Create the crate with `#![forbid(unsafe_code)]` at the top of `lib.rs` and `main.rs`.
- [x] Configure Tauri for product name `Avandar`, identifier `com.avandarlabs.desktop`, a 1280 by 800 main window, `hiddenInset` title bar on macOS, and NSIS plus DMG bundles.
- [x] Configure Vite integration with `devUrl = "http://127.0.0.1:5173"`, `frontendDist = "../../../dist"`, and a root-level before-build command. Leave `beforeDevCommand` unset because `scripts/devDesktop.sh` remains the single owner of starting or reusing the development server.
- [x] Keep capability permissions minimal. At this stage use only the Tauri core permissions needed to open the bundled main window.
- [x] Run the failing test again and confirm it passes.
- [x] Run `pnpm install` to update `pnpm-lock.yaml`.

## Task 2: Prove Bundled DuckDB and Parquet

- [x] Write `apps/desktop/src-tauri/tests/cross_platform_spike.rs` first. It must create a temporary DuckDB database, create a table containing null, boolean, signed integer, unsigned-compatible integer, floating point, text, date, timestamp, decimal, list, and blob values, export it to Parquet, read it back, and assert the normalized row representation.
- [x] Add a second test that proves the probe succeeds after setting DuckDB's extension policy so implemented paths cannot install or load downloaded extensions.
- [x] Run:

```bash
pnpm --filter @avandar/desktop cargo:test --test cross_platform_spike duckdb
```

Expected RED: compilation fails because the spike module does not exist.

- [x] Implement only the reusable value-normalization and Parquet probe in `src/spike/duckdb.rs`. Do not add production command handlers yet.
- [x] Use parameter binding for values. File paths may be quoted only by a dedicated tested path-literal helper.
- [x] Run the targeted test again.

Expected GREEN: both DuckDB tests pass without a network request or extension installation.

## Task 3: Prove Native Keyring Backends Compile

- [x] Add compile-time tests that construct the Avandar keyring entry through a tiny `CredentialStore` trait without shell commands or FFI.
- [x] Add an ignored, environment-gated real integration test named `native_keychain_round_trip`. It writes a random test-only value, reads it, replaces it, deletes it, and verifies absence. The cleanup must run even after assertion failure.
- [x] Run:

```bash
pnpm --filter @avandar/desktop cargo:test --test cross_platform_spike keychain
```

Expected RED: missing keychain adapter.

- [x] Implement the smallest adapter in `src/spike/keychain.rs` using `keyring::Entry`.
- [x] Map missing-entry behavior separately from backend failure. Never log the test secret.
- [x] Run the target test again and confirm GREEN.
- [x] On a developer machine, optionally run the real test only with `AVA_RUN_NATIVE_KEYCHAIN_TESTS=1`. CI runs it only on protected runners where native prompts are acceptable.

## Task 4: Add the Three-Target Compile Matrix

- [x] Add a failing workflow-lint test or script assertion that expects three jobs: `macos-15` for `aarch64-apple-darwin`, `macos-15-intel` for `x86_64-apple-darwin`, and `windows-latest` for `x86_64-pc-windows-msvc`.
- [x] Create `.github/workflows/desktop-tauri-spike.yaml` with an unsigned compile-and-test matrix for pull requests that touch desktop/Tauri files and for manual dispatch.
- [x] Each unsigned job checks out the repo, enables Corepack, installs the pinned Node version used by existing CI, runs `pnpm install --frozen-lockfile`, installs stable Rust, enables Rust caching, installs the target, runs formatting and clippy, runs the spike tests, and builds a non-publishing bundle.
- [x] macOS jobs must use native runners for their architecture. Do not claim an x64 proof from an ARM-only compile unless the actual x64 bundle is produced.
- [x] Windows must build on Windows, not Wine.
- [x] Upload unsigned spike bundles and test logs as CI artifacts.

## Task 5: Prove Platform Signing and Update Installation Early

- [ ] Stop before protected signing work until the user has selected a Windows Authenticode provider and configured the `desktop-signing-spike` environment. Show the provider-neutral requirements from Plan 05 plus the exact test updater secrets `TAURI_SPIKE_SIGNING_PRIVATE_KEY` and `TAURI_SPIKE_SIGNING_PRIVATE_KEY_PASSWORD`; map those secrets to Tauri's expected environment variables only inside the protected jobs.
- [ ] Add `createUpdaterArtifacts: true` to the base scaffold. A placeholder endpoint/public key is allowed only for unsigned local and pull-request builds, where no update-installation claim is made.
- [ ] Initialize the pinned Rust updater and process plugins for the spike proof. Do not add their JavaScript packages or renderer permissions; production access remains behind Avandar commands.
- [ ] Require a pre-provisioned, test-only Tauri updater key pair in a protected `desktop-signing-spike` GitHub environment. Store the public key as `TAURI_SPIKE_SIGNING_PUBLIC_KEY`; its matching private key is available only as the masked secret named above. The pair must be distinct from production and shared consistently across all three protected target jobs.
- [ ] In every protected job, generate a temporary Tauri config overlay under `RUNNER_TEMP` containing the real test public key and the fixed CI-local updater endpoint. Pass that overlay to both N and N+1 builds with `tauri build --config <temporary-config>`, then delete it in an always-run cleanup step. Add workflow tests that reject a protected build which omits this overlay or still contains the placeholder public key.
- [ ] Keep the test private key out of repository files, caches, workflow artifacts, and logs.
- [ ] Add a test that fails when an updater artifact exists without its sibling signature or when `latest.json` omits any produced target.
- [ ] Add protected, manual-dispatch-only signing jobs that use the real Apple Developer ID/notarization credentials and the user-approved Windows signing provider described in Plan 05. Pull requests must never receive these credentials. The protected jobs sign the minimal target installers, verify their platform signatures, and fail when credentials are absent. Do not continue the port on unsigned substitutes.
- [ ] Build minimal signed versions N and N+1 with the same updater public key. Serve N+1 updater metadata from a CI-local HTTP server, install N on each native runner, invoke the narrow update proof command, relaunch, and assert N+1 starts. This test must not publish a GitHub Release.
- [ ] Tamper with the N+1 updater bundle and assert installation is rejected before the executable is replaced.
- [ ] Record the exact platform-signature, notarization, updater-signature, install, relaunch, and version evidence as protected CI artifacts with secrets redacted.
- [ ] Plan 05 will productize this proof for final GitHub Releases. It does not defer the proof itself.

## Task 6: Stop/Go Review

- [ ] Run locally:

```bash
pnpm --filter @avandar/desktop cargo:check
pnpm --filter @avandar/desktop cargo:fmt
pnpm --filter @avandar/desktop cargo:test
pnpm --filter @avandar/desktop cargo:clippy
pnpm --filter @avandar/desktop exec tauri build --debug --no-bundle
git diff --check
```

- [ ] Inspect CI artifacts from all three targets. Confirm bundled DuckDB opens, Parquet round-trips, the native keyring backend compiles, platform signatures verify, and the signed N-to-N+1 update installs.
- [ ] Search the new Rust crate for prohibited implementation choices:

```bash
rg -n "unsafe|Stronghold|Bun|electrobun|Command::new|std::process" apps/desktop/src-tauri
```

Expected: only the deliberate `forbid(unsafe_code)` policy and dependency/provenance text appear. No application-authored unsafe block, shell command, Stronghold, Bun, or Electrobun reference exists.

- [ ] If any target cannot compile bundled DuckDB or the native keyring backend, stop. Document the exact failure and revise the design before porting services.
- [ ] If all gates pass, remove temporary spike-only wrappers only when their reusable logic has moved into the production modules named by later plans.

## Exit Gate

This plan is complete only when the reusable Tauri scaffold builds on all three targets, DuckDB Parquet behavior is tested, keyring backends compile, minimal installers are platform-signed, signed N-to-N+1 updates install on every target, tampered updates are rejected, and no later business subsystem has been ported prematurely.

## Official References

- [Tauri with Vite](https://v2.tauri.app/start/frontend/vite/)
- [Calling Rust from the frontend](https://v2.tauri.app/develop/calling-rust/)
- [Tauri updater](https://v2.tauri.app/plugin/updater/)
- [GitHub Actions distribution](https://v2.tauri.app/distribute/pipelines/github/)
