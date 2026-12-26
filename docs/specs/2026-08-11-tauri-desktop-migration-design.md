# Tauri Desktop Migration Design

**Date:** 2026-08-11
**Status:** Approved for implementation. Amended 2026-12-26
**Scope:** Replace the implemented Electrobun desktop application with Tauri on macOS and Windows
**Order of work:** [Desktop App on Tauri Roadmap](../roadmaps/2026-12-26-desktop-tauri-roadmap.md)

## What Changed Since August

This document describes the native side. The roadmap decides the order, and wins
where the two differ.

| Topic | August | Now |
| --- | --- | --- |
| Certificates and signing | Proven in the first task | Real certificates, notarization and clean-computer tests come last (U1 to U3). Everything before that is proven with throwaway keys (T28, T29, T32) |
| Local database schema | One SQLite migration for each Postgres migration | One baseline generated from `supabase/schemas/`, rewritten when the schema changes. It is frozen at launch, and later migrations are then converted one to one (T30, U3) |
| Screens | Only the implemented native services are ported | The screens also move to native DuckDB and files on disk (T10 to T16) |
| Cloud features | Unavailable unless ported one by one | They go through one native path (T08, decision D2) |
| Sign-in | Email and password inside the app | In the system browser with PKCE, which is the only way into a release build (T14, decision D3). The native side still owns the session |
| Earlier desktop behavior | A baseline to match | Nobody has ever signed in to the desktop app, so no sign-in or data behavior is kept for compatibility (decision D2) |
| Tests of the packaged app | Smoke tests and a person | Agents drive the packaged app with Tauri's official WebdriverIO service (T01, decision D9) |
| Where the checks run | On GitHub, for every pull request | On an Apple Silicon Mac until T33. Then on GitHub for all three targets, which is the first proof on Windows |
| Where the work collects | Not stated | On `feat/tauri`. Only the user merges it into `develop`, in U2 (decision D1) |
| Oldest macOS | Not stated | macOS 15 (decision D8) |
| Sync | A later, separate design | T17 to T23 |

Since August the web app has also gained or extended maps, cases with comments, crosswalks,
data dictionaries, geocoding, plugins, public publishing, PDF import, more
connectors, offline AI, billing limits and captcha. The roadmap places each one.

## Summary

Avandar will replace its Electrobun and Bun desktop runtime with a Tauri 2
application whose privileged backend is written in Rust. The existing React and
Vite application, platform interfaces, TypeScript desktop clients, IPC contract
definitions, generated SQLite schema, and web behavior remain in place where
their contracts are still appropriate.

This design ports only desktop functionality that is implemented today. The
roadmap adds the rest. This design does not cover the planned synchronization
engine. It does establish the ownership, authentication, error, and persistence
boundaries that the later offline-first synchronization design will require.

The targets are macOS Apple Silicon, macOS Intel, and Windows x64. Signed
installers and automatic updates are published through GitHub Releases in the
roadmap's final stage. No earlier work depends on a certificate.

No production Electrobun application was released. The Tauri application may
therefore create fresh application data, databases, blob storage, and keychain
entries. No legacy data or credential migration is required.

## Why Migrate Now

The current desktop implementation has completed much of its platform boundary
and native-service proof of concept, but it has not implemented the sync engine,
Windows support, signing, automatic updates, or a production release pipeline.
Migrating now avoids implementing those larger surfaces against Bun and then
porting them to Rust.

The existing design intended the shell to be replaceable. That intention mostly
held: React depends on platform interfaces and typed desktop clients rather than
directly on native APIs. The main rewrite is the privileged runtime and its
transport, not the application UI.

## Current Baseline

The current desktop application contains approximately 2,600 lines of
production TypeScript across its privileged main process, preload, and desktop
adapters, plus approximately 2,000 lines of native-layer tests. Its implemented
surface includes:

- A macOS Electrobun window and application menu
- A DOM-event and preload bridge to Electrobun IPC
- Three SQLite operations: run, query, and transaction
- Three DuckDB operations: raw query, Parquet load, and source import
- Six dataset-blob operations: put, get, delete, exists, list, and stat
- Four authentication operations: sign in, sign out, get session, and refresh
- Two Supabase server operations: PostgREST RPC and Edge Function invocation
- SQLite migration loading and execution
- One-shot Supabase snapshot bootstrap
- Native DuckDB through the Node DuckDB binding
- macOS Keychain access through `/usr/bin/security` and `Bun.spawn`
- A filesystem-backed dataset blob store

At the start of this design, the desktop TypeScript suite passes 80 unit tests
and its TypeScript check passes. The migration uses those behaviors as the
parity baseline, except where this specification deliberately replaces the
authentication and XLSX-import implementations.

## Goals

- Remove Bun and Electrobun completely from the desktop runtime, build, tests,
  dependency graph, and active desktop documentation.
- Run the existing React and Vite application inside a Tauri 2 system webview.
- Implement every privileged desktop service in safe Rust.
- Preserve the existing platform interfaces and TypeScript desktop client
  behavior when their contracts remain suitable.
- Keep SQLite, DuckDB, datasets, credentials, and Supabase networking behind a
  narrow Tauri command boundary.
- Provide local-only operation after an authenticated user relaunches offline.
- Avoid persisting expired access tokens as offline identity.
- Prepare macOS and Windows installers and automatic updates that need only real
  certificates and keys to be released.
- Preserve clean boundaries for a later offline synchronization engine without
  implementing speculative sync infrastructure now.
- Keep the existing web application behavior unchanged.

## Non-Goals

- Migrating Bun-based non-desktop applications elsewhere in the repository
- Implementing the planned mutation outbox or sync engine (roadmap T17 to T23)
- Implementing conflict resolution, tombstones, pull cursors, or cross-device
  convergence
- Migrating data or credentials from unreleased Electrobun builds
- Adding new authentication methods. Signing in through the browser, which captcha
  requires, is roadmap T14
- Adding Linux support
- Publishing to the Mac App Store or Microsoft Store
- Adding MSI packaging while NSIS satisfies the Windows distribution need
- Reworking the React application beyond the desktop transport, title-bar, and
  recovery-state changes required for Tauri. Roadmap T10 to T16 cover the screens

## Decisions

### Use a full Rust native core

Tauri owns the application lifecycle, windows, commands, capabilities, menus,
packaging, signing, and updates. Rust owns SQLite, DuckDB, dataset files,
credentials, Supabase authentication, Supabase REST calls, and snapshot
bootstrap.

A Node sidecar is rejected because it would preserve a second privileged
process, add another IPC and supervision boundary, and retain native Node-module
packaging problems. Direct renderer use of SQL, filesystem, Stronghold, or HTTP
plugins is rejected because it would scatter privileged state and make the
future synchronization engine easier to bypass.

### Keep the renderer platform boundary

The following renderer-facing concepts remain:

- `PlatformProvider`
- `DuckDbClient`
- `RdbClient`
- `DatasetBlobStore`
- `AuthProvider`
- `ServerApiClient`
- TypeScript IPC request and response contracts
- Desktop client implementations that delegate to native commands

The Electrobun-specific global bridge is replaced with a Tauri transport using
`@tauri-apps/api/core` `invoke`. Commands are concrete, named operations rather
than one untyped dispatcher. TypeScript continues to parse responses at the
renderer boundary, while Rust uses corresponding Serde request and response
types.

### Keep secrets and networking in Rust

The renderer receives no access token, refresh token, keychain capability,
unrestricted HTTP capability, or direct Supabase client on the desktop path.
Rust is the only Supabase network egress for the desktop application.

Renderer paths that call Supabase directly have no session on the desktop. They
work through one narrow native path that is limited to Avandar's own Supabase
project (roadmap T08, decision D2). Until that lands they are unavailable. Web
behavior remains unchanged.

### Use native OS credential stores

The Rust `keyring` ecosystem provides target-specific macOS Keychain and Windows
Credential Manager backends. The application uses those native backends
directly from Rust. It does not shell out to platform commands and does not own
FFI code.

Tauri Stronghold is not used. Stronghold would introduce a vault and vault-key
management problem without improving the desired OS-account-backed unlock
behavior.

### Use dedicated database workers

SQLite and DuckDB each run on a dedicated worker thread that exclusively owns
its connection. Async Tauri commands send typed requests over bounded channels
and await one-shot responses.

This design provides deterministic ordering, preserves database transaction
boundaries, keeps blocking native work off the asynchronous runtime, and avoids
holding a broad mutex guard across an `await` point.

### Make XLSX import independent of runtime downloads

The Electrobun handler currently runs `INSTALL excel; LOAD excel;` before an
XLSX import. DuckDB documents extension installation as a download into a local
extension directory. A fresh offline installation therefore cannot rely on that
path.

The Tauri implementation parses XLSX input using the pure-Rust `calamine`
library, normalizes cells into an internal tabular representation, inserts them
through the owned DuckDB connection, and exports the resulting relation to
Parquet. CSV and Parquet continue to use DuckDB-native readers.

The migration includes fixture-based parity tests for headers, empty cells,
dates, booleans, mixed types, multiple sheets, and malformed workbooks. Runtime
DuckDB extension downloads are disabled for implemented import paths.

References:

- [DuckDB extension installation](https://duckdb.org/docs/lts/extensions/overview#installing-more-extensions)
- [DuckDB Excel import](https://duckdb.org/docs/lts/guides/file_formats/excel_import)
- [calamine Rust API](https://docs.rs/calamine/latest/calamine/)

## Architecture

```text
React and existing platform clients
                |
        typed Tauri commands
                |
       Rust command adapters
                |
    +-----------+-------------+----------------+
    |           |             |                |
 SQLite      DuckDB       Auth and HTTP    Dataset files
 worker      worker       async services   filesystem
    |           |             |
 metadata   datasets      OS keychain
 database   and Parquet   Supabase APIs
```

### Rust module ownership

The Rust source uses the directory tree to express ownership and keeps
`mod.rs` files focused on re-exports, shared private types, and small assembly
logic.

```text
apps/desktop/src-tauri/
  Cargo.toml
  build.rs
  tauri.conf.json
  capabilities/
    main.json
  src/
    lib.rs
    main.rs
    app/
      mod.rs
      paths.rs
      setup.rs
      state.rs
      startup.rs
    commands/
      mod.rs
      auth.rs
      dataset_blobs.rs
      duckdb.rs
      rdb.rs
      server_api.rs
      startup.rs
      updates.rs
    auth/
      mod.rs
      client.rs
      offline_session.rs
      session.rs
    keychain/
      mod.rs
      native.rs
    sqlite/
      mod.rs
      migrations.rs
      requests.rs
      worker.rs
    duckdb/
      mod.rs
      import/
        mod.rs
        csv.rs
        parquet.rs
        xlsx.rs
      requests.rs
      values.rs
      worker.rs
    dataset_blobs/
      mod.rs
      keys.rs
      store.rs
    server_api/
      mod.rs
      edge_functions.rs
      rpc.rs
    snapshot/
      mod.rs
      insert.rs
      pull.rs
    error/
      mod.rs
      ipc_error.rs
      native_error.rs
```

Production Rust modules should remain cohesive and normally below the
repository's roughly 400-line smell threshold. Test modules follow the same
ownership boundaries and are split by behavior when necessary.

### Application state

Tauri-managed state contains handles to:

- The SQLite worker
- The DuckDB worker
- The dataset blob store
- The native keychain service
- The authentication session manager
- A reusable `reqwest` client
- The startup readiness registry

No database connection is exposed through Tauri-managed shared state. Worker
handles expose only typed request methods.

### Startup sequence

1. Resolve fresh Tauri application data and resource paths.
2. Initialize structured redacted logging.
3. Start the SQLite worker and create the database from the generated baseline,
   or apply the changes that follow a frozen baseline.
4. Start the DuckDB worker and verify required built-in capabilities.
5. Initialize the dataset blob root.
6. Initialize the OS keychain backend.
7. Restore an online or offline authentication state.
8. Register Tauri managed state and concrete commands.
9. Expose startup readiness to React.
10. Check for an update after local startup completes.

The window opens even if one service fails. React receives a structured startup
status and displays translated recovery UI. Network and updater failures never
block local startup. A failed SQLite migration disables relational features. A
failed DuckDB start disables analytical features. Neither failure silently
deletes or recreates user data. Before version 0.1.0 there is no user data to
protect, so a rewritten baseline rebuilds the database.

## IPC and Capabilities

### Command surface

The implemented IPC surface is eighteen concrete operations. Seventeen of them
carry over. `auth_sign_in` takes a password, so it exists only in development and
test builds until roadmap T14 replaces it with the browser hand-over. It is absent
from release builds:

| Area           | Commands                                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| RDB            | `rdb_run`, `rdb_query`, `rdb_transaction`                                                                                      |
| DuckDB         | `duckdb_run_raw_query`, `duckdb_load_parquet`, `duckdb_load_source`                                                            |
| Dataset blobs  | `dataset_blob_put`, `dataset_blob_get`, `dataset_blob_delete`, `dataset_blob_exists`, `dataset_blob_list`, `dataset_blob_stat` |
| Authentication | `auth_sign_in`, `auth_sign_out`, `auth_get_session`, `auth_refresh_if_needed`                                                  |
| Server API     | `server_api_rpc`, `server_api_invoke_function`                                                                                 |

Startup readiness, native dataset-source selection, and updater operations are
new Tauri shell commands, not ports of Electrobun business behavior.

### Binary and path handling

- Dataset source selection retains the native path in Rust and returns an
  opaque, one-use selection identifier to the renderer.
- `duckdb_load_source` consumes that identifier. Arbitrary renderer-supplied
  absolute paths are rejected.
- Dataset blob keys are opaque, normalized relative keys validated in Rust.
- Large files do not cross IPC as base64.
- Rust constructs all canonical dataset and Parquet paths.
- Tauri channels are used only when byte streaming to the renderer is genuinely
  required.
- Direct binary responses are used for bounded byte results.

### Security boundary

The production main-window capability admits only bundled application content
and the explicit Avandar commands it needs. It does not grant general shell,
filesystem, SQL, Stronghold, or HTTP plugin permissions.

Development may admit the configured localhost Vite origin through a separate
development-only capability. That remote origin is not present in production
configuration.

References:

- [Tauri commands and channels](https://v2.tauri.app/develop/calling-rust/)
- [Tauri capabilities](https://v2.tauri.app/security/capabilities/)

## Authentication and Offline Sessions

### Session model

The native authentication manager has four externally visible states:

- `signed_out`
- `refreshing`
- `online`
- `offline_authenticated`

It serializes all refresh operations so one refresh token cannot be rotated by
concurrent requests. Supabase refresh tokens are single-use outside the
documented reuse cases, so a single refresh owner is a correctness requirement.

### Persisted credentials

The OS keychain stores:

- The current refresh token
- A minimal offline-session descriptor containing user ID, email, session ID,
  and the timestamp of the last successful online authentication

Access tokens are memory-only. The renderer never receives a token of either kind.
A release build never handles a password: sign-in happens in the system browser. The
development and test path uses a password only for its request, never stores it, and
is removed in roadmap T14.

The offline descriptor is local identity, not a network credential. Possession
of the OS keychain entry is sufficient to reopen local Avandar data on the same
OS account, as approved for this product.

### Launch behavior

1. If no keychain entry exists, enter `signed_out`.
2. If an entry exists, attempt a refresh.
3. If refresh succeeds, atomically replace the rotated refresh token and enter
   `online`.
4. If refresh fails because connectivity is unavailable, restore the descriptor
   and enter `offline_authenticated`.
5. If Supabase definitively rejects the refresh token, delete the stored session
   and enter `signed_out`.

Network operations require `online` state and a valid access token. When an
offline session reconnects, the first network operation triggers the serialized
refresh path before sending its request.

### Sign-out behavior

Sign-out deletes local keychain entries and clears memory immediately. When
online, Rust also attempts a current-session Supabase sign-out. When offline,
remote revocation cannot be guaranteed, but the deleted refresh token is no
longer usable by Avandar on the device.

### Removed authentication code

The migration deletes rather than ports:

- The `/usr/bin/security` command wrapper
- `Bun.spawn` and its fake-spawner tests
- The cached expired access-token payload
- Planned PowerShell or `cmdkey` credential handling
- Electrobun preload and FFI workarounds
- Any Stronghold experiment introduced during implementation

References:

- [Supabase sessions and refresh rotation](https://supabase.com/docs/guides/auth/sessions)
- [Supabase Auth architecture](https://supabase.com/docs/guides/auth/architecture)
- [Rust keyring](https://docs.rs/keyring/latest/keyring/)
- [Tauri Stronghold](https://v2.tauri.app/plugin/stronghold/)

## Local Data and Future Offline Capability

### Tauri parity

The parity release guarantees:

- SQLite reads and implemented local writes work without connectivity.
- DuckDB queries and CSV, XLSX, and Parquet imports work without connectivity.
- Dataset files remain local and usable without connectivity.
- A previously authenticated OS user can relaunch into local-only operation.
- Server-only operations return explicit offline errors instead of disappearing
  or being silently queued.
- Local functionality is not disabled merely because Supabase is unavailable.

### Architectural invariants for later synchronization

- Rust is the only desktop Supabase network egress.
- The renderer cannot bypass native persistence through direct SQL or file APIs.
- SQLite transactions have stable boundaries suitable for later atomic outbox
  writes.
- Network, authentication, and local-data failures have distinct error codes.
- Connectivity is derived from real request outcomes, not only
  `navigator.onLine`.
- Snapshot bootstrap is resumable and idempotent.
- Native logs record state transitions without tokens or user data.

### Offline-first work after parity

Roadmap T17 to T23 rewrite the existing synchronization design for the proven Rust
architecture, one spec per milestone. Together they cover:

1. Transactional mutation outbox
2. Retry and backoff
3. Pull cursors and incremental synchronization
4. Tombstones and deletion propagation
5. Conflict detection and resolution
6. Connectivity and synchronization-status UI
7. Crash recovery and outbox replay
8. Cross-device convergence testing

No outbox schema or speculative synchronization abstraction is introduced by
this migration.

## Errors and Observability

### IPC error shape

Every command failure serializes a safe error containing:

- Stable error code
- User-safe message key or structured display data
- Retryability flag
- Optional non-sensitive context

The renderer translates displayable recovery messages through Lingui. Rust does
not format English UI copy.

Error categories include:

- Validation
- Offline
- Authentication required
- Session expired
- SQLite
- DuckDB
- Filesystem
- Keychain
- Network
- Update
- Internal

### Logging

Native logs are structured and redact:

- Passwords
- Access and refresh tokens
- Authorization headers
- SQL binding values
- Dataset contents
- Keychain payloads

Errors retain enough subsystem, operation, and causal information for diagnosis
without exposing secrets. Tests use sentinel secrets and fail if those values
appear in IPC errors, stdout, stderr, or log files.

## Packaging, Signing, and Updates

### Order

Installers, signing and updates are built and tested with throwaway certificates
and keys first (roadmap T28, T29 and T32). The real ones are added in the final
stage (U1 to U3). The update key is separate from the Apple and Microsoft
certificates, so updates can be proven without either.

DuckDB's ready-made spatial extension needs special care on macOS. Under the
hardened runtime that notarization requires, macOS refuses to load it, and the
file cannot carry a normal code signature because DuckDB adds its own data after
the program code. Decision D10 covers how it ships.

### Target matrix

This is the final state, after U2.

| Platform | Architecture  | Installer                    |
| -------- | ------------- | ---------------------------- |
| macOS    | Apple Silicon | Signed and notarized DMG     |
| macOS    | Intel         | Signed and notarized DMG     |
| Windows  | x64           | Signed NSIS setup executable |

### GitHub release flow

A protected, tag-driven GitHub Actions workflow builds on each target operating
system. The separate desktop check workflow, turned on in roadmap T33, builds and
tests unsigned artifacts but cannot publish a release.

A versioned GitHub Release contains:

- Platform installers
- Tauri updater bundles
- Updater signatures
- `latest.json`
- Human-readable release notes

The application checks for updates only after local startup. Failure to reach
GitHub is normal offline behavior. Downloads are visible to the user, updater
signature verification is mandatory, and installation requires an explicit
restart action.

The updater public key is embedded in the application. Its private key and
platform-signing credentials exist only in protected GitHub environments.

References:

- [Tauri updater](https://v2.tauri.app/plugin/updater/)
- [Tauri GitHub distribution](https://v2.tauri.app/distribute/)
- [Tauri Windows installers](https://v2.tauri.app/distribute/windows-installer/)
- [Tauri macOS signing](https://v2.tauri.app/distribute/sign/macos/)
- [Tauri Windows signing](https://v2.tauri.app/distribute/sign/windows/)

## Testing Strategy

Implementation follows red/green TDD for every ported subsystem.

### Rust unit tests

- Path and dataset-key validation
- SQLite and DuckDB value conversion
- Session state transitions
- Refresh serialization
- Offline versus rejected-session classification
- Error redaction
- XLSX type and header inference
- Update decision logic

### Rust integration tests

- Fresh SQLite database migration and repeat launch
- SQLite run, query, and transaction behavior
- Snapshot insertion and rollback
- Real temporary DuckDB database and Parquet output
- CSV, XLSX, and Parquet import fixtures
- Atomic blob writes and simulated rename failure
- Platform-native keychain set, get, replace, and delete tests gated by an
  explicit environment flag
- Mock Supabase Auth, RPC, and Edge Function servers
- Offline launch, reconnect, rejected refresh, and offline sign-out
- Clean database and worker shutdown

### Contract parity

The tests keep an explicit command manifest on both sides. They fail when a
TypeScript desktop contract lacks a Rust command, when Rust exposes an
unregistered business command, or when request and response fixtures serialize
incompatibly.

### Renderer and UI tests

- Existing Vitest coverage remains.
- Tauri IPC is mocked through Tauri's frontend mock API.
- Existing Playwright user flows remain the repository's browser E2E framework.
- Desktop-specific Playwright cases exercise the Vite-rendered UI with mocked
  native commands for online, offline, failure, and recovery states.
- E2E tests continue to use UI interactions rather than direct database calls.

The packaged application is driven with Tauri's official test service, WebdriverIO
with `@wdio/tauri-service`, and the driver it embeds (roadmap T01, decision D9). It
runs on an Apple Silicon Mac first, for both Mac builds, and on all three targets
from T33. This reverses the August choice. No person tests builds before the final
stage, so smoke tests alone would leave every screen unproven. The test driver must
be absent from release builds. Playwright remains the framework for the web layer in
a browser, because it cannot attach to the macOS web view. Native menus and system
dialogs are checked with the computer-use skill.

### Packaged smoke tests

From roadmap T33, GitHub Actions launches the built application on macOS and
Windows. Before that, the same checks run locally on a Mac. Each run waits for a
native readiness marker, verifies expected startup state, requests clean
shutdown, and inspects redacted logs.

Manual release acceptance on clean machines happens once, in roadmap U2. The full
list is there. It includes:

1. Install
2. Launch
3. Sign in through the browser
4. Quit and relaunch offline
5. Use currently reachable local SQLite and DuckDB features offline
6. Reconnect and refresh the session
7. Sign out
8. Install a signed update from the previous release fixture
9. Uninstall

CSV, XLSX, and Parquet import parity is proven by Rust integration tests and
desktop-adapter tests, on every target from T33. The import screens still use the in-browser
DuckDB and never call the native import. Moving them is roadmap T11.

References:

- [Tauri testing overview](https://v2.tauri.app/develop/tests/)
- [Tauri IPC mocking](https://v2.tauri.app/develop/tests/mocking/)
- [Tauri WebDriver support](https://v2.tauri.app/develop/tests/webdriver/)

## Bun and Electrobun Removal

### Desktop files removed

- `apps/desktop/electrobun.config.ts`
- `apps/desktop/preload/`
- `apps/desktop/types/electrobun-deps.d.ts`
- Electrobun transport and bridge modules under `apps/desktop/main/ipc/`
- Bun main-process service implementations replaced by Rust
- Bun-only integration tests replaced by Rust tests

### Desktop-facing files updated

- `apps/desktop/package.json` uses pnpm, Tauri CLI, and Node-based TypeScript
  test tooling only.
- Root desktop build and development scripts do not invoke Bun. The schema
  generation and check scripts already run without it.
- `scripts/devDesktop.sh` is replaced or rewritten for Tauri.
- Desktop-facing shared comments, types, global names, and errors no longer
  refer to Bun or Electrobun.
- Electrobun draggable-region classes become Tauri drag-region attributes or
  scoped Tauri window calls.
- Lint and ignore rules remove desktop Bun and Electrobun exceptions.
- The desktop README documents Rust and Tauri prerequisites and workflows.
- Active desktop CI uses pnpm, Node, Rust, and native platform toolchains.

The repository's `.bun-version` and unrelated Bun server applications remain
until their separate repository-wide migration. The desktop package must not
depend on them.

### No-Bun acceptance checks

- A clean machine without Bun can install dependencies, generate and check the
  desktop schema, run desktop tests, run the desktop development shell,
  and build installers.
- The `@avandar/desktop` dependency graph contains neither `bun` nor
  `electrobun` packages.
- No executable desktop script invokes `bun`, `bunx`, or a Bun test runner.
- No active code reachable from the desktop entry points references the Bun
  global, `bun:` modules, Electrobun globals, or Electrobun types.
- A repository search over active desktop code and desktop-facing shared code
  returns no stale runtime references.
- Historical Electrobun design documents may remain for provenance, but they
  are marked superseded and are not implementation instructions.

## Implementation Scope

The implementation plans for this design may modify only the desktop migration
surface:

- `apps/desktop/`
- Desktop-facing platform and IPC code under `shared/`
- Desktop-facing client adapters under `packages/`
- Desktop detection and title-bar integration under `src/`
- Root desktop scripts and package commands
- Desktop-related lint and TypeScript configuration
- Desktop CI and release workflows
- Desktop architecture, testing, and operational documentation

This design needs no Supabase schema changes. Some later roadmap milestones do, and
each one says so. Changes to unrelated Bun-based servers are out of scope.

## Risks and Mitigations

### DuckDB build and packaging

`duckdb-rs` with bundled DuckDB increases compilation time and artifact size.
Both Mac builds, Parquet support and row-value serialization are proven first
(roadmap T01 and T05). Signing and update installation are proven on the Mac with
throwaway keys in T28 and T29. Windows and a real Intel Mac are first proven in T33,
so Windows problems surface late. All of this happens before any real certificate is
bought.

### XLSX semantic differences

Replacing DuckDB's Excel extension with `calamine` changes the inference
implementation. Shared fixtures and explicit normalization rules pin the
accepted Avandar behavior instead of depending on undocumented inference
details.

### Refresh-token races

Supabase refresh-token rotation can invalidate a session if concurrent callers
race. A single native session manager serializes refresh and persists each
rotated token before releasing waiting network requests.

### Platform keychain differences

macOS and Windows credential stores have different failure modes and UI. The
Windows store is first exercised in roadmap T33. A
small Avandar-owned keychain interface, target-specific dependency features,
real gated integration tests, and redaction tests keep platform details out of
authentication logic.

### Native E2E coverage

Playwright cannot directly exercise every system-webview and installer detail.
Rust integration tests and WebdriverIO runs of the packaged application cover the
native boundary, locally until roadmap T33 and on GitHub after it. Signed artifacts
and clean machines are checked in the final stage.

## Acceptance Criteria

1. The desktop application builds and runs with Tauri on macOS Apple Silicon,
   macOS Intel, and Windows x64.
2. All eighteen implemented Electrobun business operations have tested Tauri
   command parity or an explicitly specified replacement.
3. The generated SQLite baseline, RDB operations, snapshot bootstrap, dataset blobs,
   DuckDB queries, and CSV, XLSX, and Parquet imports work from fresh app data.
4. A release build signs in only through the system browser. The session uses native
   OS credential storage without shell commands, application-owned FFI, Stronghold, or
   persisted access tokens.
5. A previously authenticated user can relaunch offline and use local data.
6. Reconnection refreshes the session through one serialized native path.
7. Server API operations fail explicitly and safely when offline.
8. The renderer has no unrestricted SQL, filesystem, credential, shell, or HTTP
   capability.
9. The web application behavior remains unchanged.
10. In the final stage, signed macOS DMGs and a signed Windows NSIS installer pass
    clean-machine acceptance. Before it, the same installers pass with throwaway
    certificates.
11. In the final stage, signed updates install from GitHub Releases on all target
    architectures. Before it, updates install from a local server with a throwaway
    key.
12. Desktop unit, integration, contract, renderer, targeted Playwright, and
    packaged smoke tests pass.
13. The no-Bun acceptance checks pass on a machine where Bun is unavailable.
14. Active desktop code, dependencies, scripts, tests, and documentation contain
    no Bun or Electrobun runtime dependency.
15. The previous sync-engine plan remains unimplemented until Tauri parity is
    accepted (roadmap T09).

## Estimated Effort

The August estimate of six to nine engineer-weeks covered signed parity only, so it
no longer matches the scope. The highest-variance items are bundled DuckDB builds,
the spatial extension on macOS, XLSX normalization parity, and native credential
behavior.

The roadmap sets the order. This design covers T02 and T04 to T09, plus the
packaging and update work in T28, T29, T32 and T33.
