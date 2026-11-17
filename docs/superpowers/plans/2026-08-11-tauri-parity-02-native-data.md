# Tauri Native Data Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Port SQLite, migration execution, snapshot insertion, DuckDB queries and imports, and dataset blob storage from the Bun main process to safe Rust with tested command parity.

**Architecture:** A dedicated SQLite worker and a dedicated DuckDB worker exclusively own their connections. Tauri commands submit typed requests through bounded queues and await one-shot replies. Dataset blobs use confined relative keys, atomic filesystem writes, raw Tauri byte IPC, and native source selection with one-use opaque selections.

**Tech Stack:** Rust, rusqlite, duckdb-rs, calamine, crossbeam-channel, Tokio one-shot channels, Tauri raw IPC

## Global Constraints

- Complete Plans 00 and 01 first.
- Port only current local-data behavior. Do not add an outbox, sync cursor, tombstone, retry queue, or speculative sync abstraction.
- Keep all SQL, database handles, native paths, and blob roots in Rust.
- Do not install or load DuckDB extensions at runtime. XLSX uses `calamine`.
- Do not move large bytes through JSON or base64.
- Do not delete the Bun implementation until Plan 04 verifies parity.
- Do not commit or publish.

## File Map

Create:

- `apps/desktop/src-tauri/src/sqlite/mod.rs`
- `apps/desktop/src-tauri/src/sqlite/migrations.rs`
- `apps/desktop/src-tauri/src/sqlite/requests.rs`
- `apps/desktop/src-tauri/src/sqlite/values.rs`
- `apps/desktop/src-tauri/src/sqlite/worker.rs`
- `apps/desktop/src-tauri/src/duckdb/mod.rs`
- `apps/desktop/src-tauri/src/duckdb/requests.rs`
- `apps/desktop/src-tauri/src/duckdb/values.rs`
- `apps/desktop/src-tauri/src/duckdb/worker.rs`
- `apps/desktop/src-tauri/src/duckdb/import/mod.rs`
- `apps/desktop/src-tauri/src/duckdb/import/csv.rs`
- `apps/desktop/src-tauri/src/duckdb/import/parquet.rs`
- `apps/desktop/src-tauri/src/duckdb/import/xlsx.rs`
- `apps/desktop/src-tauri/src/dataset_blobs/mod.rs`
- `apps/desktop/src-tauri/src/dataset_blobs/keys.rs`
- `apps/desktop/src-tauri/src/dataset_blobs/selections.rs`
- `apps/desktop/src-tauri/src/dataset_blobs/store.rs`
- `apps/desktop/src-tauri/src/snapshot/mod.rs`
- `apps/desktop/src-tauri/src/snapshot/insert.rs`
- `apps/desktop/src-tauri/src/commands/rdb.rs`
- `apps/desktop/src-tauri/src/commands/duckdb.rs`
- `apps/desktop/src-tauri/src/commands/dataset_blobs.rs`
- `apps/desktop/src-tauri/tests/sqlite_parity.rs`
- `apps/desktop/src-tauri/tests/duckdb_parity.rs`
- `apps/desktop/src-tauri/tests/dataset_blob_parity.rs`
- `apps/desktop/src-tauri/tests/snapshot_parity.rs`
- `apps/desktop/src-tauri/tests/fixtures/import/basic.csv`
- `apps/desktop/src-tauri/tests/fixtures/import/basic.parquet`
- `apps/desktop/src-tauri/tests/fixtures/import/types.xlsx`
- `apps/desktop/src-tauri/tests/fixtures/import/multiple-sheets.xlsx`
- `apps/desktop/src-tauri/tests/fixtures/import/malformed.xlsx`
- `apps/desktop/sync/table-manifest.json`

Modify:

- `apps/desktop/src-tauri/src/app/setup.rs`
- `apps/desktop/src-tauri/src/app/state.rs`
- `apps/desktop/src-tauri/src/app/startup.rs`
- `apps/desktop/src-tauri/src/commands/mod.rs`
- `apps/desktop/src-tauri/src/lib.rs`
- `apps/desktop/src-tauri/tauri.conf.json`
- `shared/platform/ipc/client.ts`
- `shared/platform/ipc/contracts/DatasetBlobContracts.ts`
- `shared/platform/ipc/contracts/DuckDbContracts.ts`
- `apps/desktop/sync/syncable-tables.ts`
- `apps/desktop/sync/syncable-tables.test.ts`

Reference without editing:

- `apps/desktop/main/services/SqliteService/Sqlite.ts`
- `apps/desktop/main/services/loadMigrations/loadMigrations.ts`
- `apps/desktop/main/services/SnapshotBootstrap/SnapshotBootstrap.ts`
- `apps/desktop/main/services/createDuckDbService/createDuckDbService.ts`
- `apps/desktop/main/services/createFileSystemDatasetBlobStore/createFileSystemDatasetBlobStore.ts`
- Current Bun integration tests under `apps/desktop/main/`

## Required Worker Interfaces

```rust
#[derive(Clone)]
pub struct SqliteWorkerHandle {
    sender: crossbeam_channel::Sender<SqliteRequest>,
}

pub struct SqliteWorkerOwner {
    handle: SqliteWorkerHandle,
    join_handle: Option<std::thread::JoinHandle<()>>,
}

pub enum SqliteRequest {
    Run { request: RunRequest, reply: tokio::sync::oneshot::Sender<NativeResult<RunResponse>> },
    Query { request: QueryRequest, reply: tokio::sync::oneshot::Sender<NativeResult<QueryResponse>> },
    Transaction { request: TransactionRequest, reply: tokio::sync::oneshot::Sender<NativeResult<TransactionResponse>> },
    SnapshotInsert { request: SnapshotInsertRequest, reply: tokio::sync::oneshot::Sender<NativeResult<SnapshotInsertResponse>> },
    Shutdown { acknowledged: tokio::sync::oneshot::Sender<()> },
}
```

DuckDB follows the same shape with its own request enum. Cloneable request handles never own the thread join handle. The app state owns one non-cloneable worker owner for shutdown. Async command adapters use `try_send`; a full queue returns the stable `service_busy` error and a disconnected queue returns `service_unavailable` without blocking a Tokio worker. Dropping an unanswered request returns `service_unavailable`. Shutdown sends an acknowledged request, waits with a named timeout, then joins through `spawn_blocking`; timeout becomes a redacted shutdown diagnostic and must never hang window teardown.

## Required Dataset Identity and Path Contract

- Every renderer-controlled `datasetId` must parse as a UUID before it reaches SQL or a path resolver.
- The one canonical Parquet key is `datasets/<datasetId>/data.parquet` under `AppPaths.blobs_dir`. Both import and view-loading resolve this key through `DatasetBlobKey`; no second dataset root exists.
- `duckdb_load_source` accepts `{ selectionId, datasetId, format }` and returns `{ datasetId, rowCount, parquetBlobKey }`, where `parquetBlobKey` is the canonical relative key and never an absolute path.
- `duckdb_load_parquet` accepts `{ datasetId }` and returns `{ tableName }`. For a valid UUID, the table name is `ds_<datasetId with hyphens replaced by underscores>`.
- Only Rust builds absolute source, destination, and DuckDB paths. A dedicated tested SQL path-literal helper may quote only paths produced by those native resolvers.

## Required DuckDB JSON Normalization

| DuckDB value                           | IPC JSON value                                                  |
| -------------------------------------- | --------------------------------------------------------------- |
| `NULL`                                 | `null`                                                          |
| Boolean                                | JSON boolean                                                    |
| Integer within JavaScript's safe range | JSON number                                                     |
| Wider integer, `HUGEINT`, or `DECIMAL` | Canonical base-10 string                                        |
| Finite floating point                  | JSON number                                                     |
| Non-finite floating point              | `value_conversion` error                                        |
| Date                                   | `YYYY-MM-DD` string                                             |
| Time                                   | `HH:mm:ss.ffffff` string                                        |
| Timestamp without timezone             | `YYYY-MM-DDTHH:mm:ss.ffffff` string without a fabricated offset |
| Timestamp with timezone                | RFC 3339 UTC string                                             |
| Interval                               | Canonical ISO 8601 duration string                              |
| List/array                             | JSON array with recursive normalization                         |
| Struct/map                             | JSON object with recursive normalization and string keys        |
| Blob                                   | JSON array of byte integers for bounded query results only      |
| Invalid UTF-8 text                     | `value_conversion` error                                        |

Tests freeze these mappings. Do not rely on Serde or duckdb-rs defaults. The blob store uses raw byte IPC and is not affected by the bounded query-row blob representation.

## Task 1: Port Migration Loading and Execution

- [ ] Copy the behavioral assertions from `Sqlite.integration.test.ts` and `loadMigrations.test.ts` into Rust tests before implementing code. Cover WAL, foreign keys, ordered filenames, non-files ignored, empty/comment-only migrations recorded, idempotent second launch, history mismatch, and all-new-migrations rollback.
- [ ] Add an integration test that applies every committed `apps/desktop/migrations/*.gen.sql` file to a fresh temporary database twice.
- [ ] Configure the migration directory as a Tauri resource and resolve it through `AppPaths`. Do not generate Rust source from `.gen.sql` files and do not edit generated migrations.
- [ ] Run:

```bash
pnpm --filter @avandar/desktop cargo:test sqlite_parity migrations
```

Expected RED: missing SQLite migration implementation.

- [ ] Implement migration discovery and execution in `sqlite/migrations.rs` using `rusqlite` transactions.
- [ ] Preserve the `_schema_migrations(name, applied_at)` contract and lexical filename ordering.
- [ ] Map migration failures to the SQLite readiness entry. Never delete or recreate the database automatically.
- [ ] Re-run and confirm GREEN.

## Task 2: Implement SQLite Value Conversion and Worker

- [ ] Write value tests first for null, boolean, signed integer, safe JavaScript integer, floating point, string, JSON object/array stringification, and byte arrays. Reject unsupported nested/big integer wire values with validation errors.
- [ ] Write RDB parity tests for run changes and last insert row ID, query row objects, positional bindings, transaction result ordering, and full rollback after a middle-statement failure.
- [ ] Write worker tests for FIFO ordering, `try_send` queue saturation, disconnected queue, response receiver cancellation, startup failure, acknowledged shutdown, bounded shutdown timeout, and clean join.
- [ ] Confirm RED.
- [ ] Implement `SqliteValue`, Serde request/response types, and the dedicated worker.
- [ ] Register `rdb_run`, `rdb_query`, and `rdb_transaction` as thin async command adapters. No command function may open a connection or contain transaction logic.
- [ ] Run:

```bash
pnpm --filter @avandar/desktop cargo:test sqlite_parity
```

Expected GREEN.

## Task 3: Port Snapshot Insertion Without Adding Sync

- [ ] Port the fixture assertions from `SnapshotBoostrap.integration.test.ts` into Rust tests for empty-table insertion, non-empty-table skip, missing/deprecated table skip, an empty remote result remaining eligible next launch, JSON stringification, boolean conversion, explicit `NULL`, per-table rollback, earlier-table durability when a later table fails, restoration when foreign keys began enabled, and preserving disabled foreign keys when they began disabled.
- [ ] Split network pull from insertion. This plan implements only `snapshot::insert`; Plan 03 implements authenticated pull and orchestration.
- [ ] Extract the current active, deprecated, and excluded table arrays into `apps/desktop/sync/table-manifest.json`. Keep `syncable-tables.ts` as a typed wrapper for generator compatibility and parse the same JSON in Rust. Do not duplicate the table list or add future sync semantics.
- [ ] Confirm RED, implement insertion through the SQLite worker, then confirm GREEN.

## Task 4: Port Dataset Blob Storage

- [ ] Port the existing blob integration tests first. Cover put/get/delete/exists/list/stat, overwrite, missing roots, Windows and POSIX separators, empty keys, absolute paths, `..` traversal, prefix listing, `.tmp` exclusion, and rename failure leaving the old final file intact.
- [ ] Add symlink escape tests on platforms that support symlinks. Canonicalize existing ancestors and reject an escape from the blob root.
- [ ] Confirm RED.
- [ ] Implement `DatasetBlobKey` validation and `DatasetBlobStore` with `atomic-write-file = 0.3.1`, pinned in Plan 00, so replacement is atomic on Windows and macOS. Use its same-directory temporary file, flush before commit, explicitly discard failed writes, and never delete the previous final blob on failure.
- [ ] Add target-specific overwrite tests on Windows and macOS proving readers observe either the old complete value or the new complete value, never a partial or missing final file.
- [ ] `dataset_blob_put` accepts `tauri::ipc::Request` with an `InvokeBody::Raw` payload and a validated `x-avandar-blob-key` header.
- [ ] `dataset_blob_get` returns `tauri::ipc::Response::new(bytes)`.
- [ ] Add `callRawIpc` to the TypeScript transport with tests using `Uint8Array`; no base64 utilities appear in the blob adapter path.
- [ ] Register the remaining four JSON commands for delete, exists, list, and stat.
- [ ] Preserve the current eager `Uint8Array` blob interface without adding a new size cap in the parity worktree. Large source imports use the native selection path and never traverse blob IPC. Record streaming as a possible future optimization only if measured usage later requires an interface change.
- [ ] Run:

```bash
pnpm --filter @avandar/desktop cargo:test dataset_blob_parity
pnpm vitest run shared/platform/ipc/tauriClient.test.ts
```

Expected GREEN.

## Task 5: Implement Safe Native Source Selection

- [ ] Write tests first for extension filtering, cancellation, expired selection, one-use selection, selection replay, format mismatch, and arbitrary absolute-path rejection.
- [ ] Add `dataset_select_source` as a shell command accepting `{ format }`. Rust opens the native file picker with only that format's supported extension and returns `{ selectionId, fileName, format }`; it never returns the absolute path to the renderer.
- [ ] Keep an in-memory `SourceSelectionRegistry` mapping random opaque IDs to canonical paths. Consume the ID atomically when `duckdb_load_source` begins.
- [ ] Do not add general filesystem plugin permissions.
- [ ] Confirm tests fail before implementation and pass after it.

## Task 6: Implement DuckDB Values, Worker, and Raw Query

- [ ] Start with tests for DuckDB row normalization created by Plan 00. Add null, integer width boundaries, unsigned overflow, decimal, date, time, timestamp, interval, list, struct/map, blob, and invalid UTF-8 behavior.
- [ ] Add raw-query parity tests for positional parameters, ordered rows, empty results, SQL errors, and values safe for JSON serialization.
- [ ] Add worker tests matching the SQLite worker ownership, queue, cancellation, and bounded shutdown tests.
- [ ] Confirm RED.
- [ ] Move reusable spike normalization into `duckdb/values.rs`, implement the worker, and register `duckdb_run_raw_query`.
- [ ] Keep application-authored unsafe forbidden even if duckdb-rs contains unsafe internally.
- [ ] Confirm GREEN.

## Task 7: Port Dataset Parquet View Loading

- [ ] Write `duckdb_load_parquet` tests first for UUID validation, canonical blob-key resolution, missing Parquet, table-name derivation, replacement of an existing view, and the exact `{ tableName }` response.
- [ ] Confirm RED.
- [ ] Implement `create or replace view ds_<validated UUID with hyphens replaced by underscores> as select * from read_parquet(<native canonical path>)` on the DuckDB worker. The command accepts no renderer path or table name.
- [ ] Re-run the focused tests and confirm GREEN.

## Task 8: Implement CSV and Parquet Import

- [ ] Write tests first using the committed fixtures. Preserve header behavior, empty fields, booleans, mixed types, row counts, quoted delimiters, malformed CSV errors, Parquet input, generated `data.parquet`, and repeat import overwrite behavior.
- [ ] Add a parity test documenting that the current native handler ignores `delimiter` and `hasHeader`. Preserve that implemented behavior in this worktree; do not add parse-option support.
- [ ] Use the consumed native source path. Rust resolves `datasets/<datasetId>/data.parquet` through the blob store under `AppPaths.blobs_dir` and never accepts a destination path.
- [ ] Implement DuckDB-native CSV and Parquet readers without runtime extension installation.
- [ ] Count rows from the written Parquet before returning success.
- [ ] Return the canonical relative `parquetBlobKey`, never the absolute destination path.
- [ ] Confirm GREEN.

## Task 9: Replace XLSX Runtime Extension Use

- [ ] Write tests first for headers, empty cells, date/time cells, booleans, errors, mixed types, multiple sheets, duplicate/empty headers, and malformed workbooks.
- [ ] Write the exact normalization policy into test names and fixtures. Default to the first visible worksheet, stable generated names for empty headers, suffixes for duplicates, and nullable widening for mixed columns.
- [ ] Confirm RED.
- [ ] Parse XLSX with `calamine`, normalize into a cohesive internal table representation, insert through the owned DuckDB connection, and export Parquet.
- [ ] Search the implementation and dependency features to prove there is no `INSTALL excel`, `LOAD excel`, download, or extension-manager path.
- [ ] Confirm GREEN.

## Task 10: Register Commands and Startup State

- [ ] Register all twelve local-data business commands plus `dataset_select_source`. Add a manifest assertion that the three RDB, three DuckDB, and six blob commands are all present exactly once.
- [ ] Initialize SQLite, DuckDB, and blob services independently during setup. Update only their corresponding readiness entries.
- [ ] Add command-manifest tests for the registered Rust handler set.
- [ ] Add shutdown tests proving both worker threads receive shutdown, flush, join, and do not leave a subsequent test database locked.

## Task 11: Native Data Verification

- [ ] Run:

```bash
pnpm --filter @avandar/desktop cargo:test sqlite_parity
pnpm --filter @avandar/desktop cargo:test snapshot_parity
pnpm --filter @avandar/desktop cargo:test duckdb_parity
pnpm --filter @avandar/desktop cargo:test dataset_blob_parity
pnpm --filter @avandar/desktop exec cargo fmt --manifest-path src-tauri/Cargo.toml --check
pnpm --filter @avandar/desktop cargo:clippy
pnpm test:desktop
pnpm type-check:desktop
git diff --check
```

- [ ] Run the Plan 00 target matrix again. Bundled imports and all local-data commands must compile on both macOS architectures and Windows x64.
- [ ] Manually run Tauri, import one CSV, one XLSX, and one Parquet file, quit, disable connectivity, relaunch, and query the local results.

## Exit Gate

This plan is complete when all twelve local-data business commands pass parity tests, migration and worker lifecycle tests pass, imports require no runtime downloads, blob bytes are never base64 encoded, source paths remain native-only, and local data works offline.

## Official Reference

- [Tauri raw requests and array-buffer responses](https://v2.tauri.app/develop/calling-rust/)
