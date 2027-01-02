# @avandar/sync

Discovers registered CRUD clients and uses their catalog to generate local SQLite schema and standard client contract checks.

## Runtime exports

| Export | Use |
| --- | --- |
| `register` | Record a client specification during isolated discovery. |
| `collect` | Join the registered clients with checked-in schema facts. |
| `generateTables` | Generate deterministic SQLite DDL from a catalog. |
| `standardCases` | Generate runnable and pending contract cases for standard clients. |
| `bindCrud` | Bind model CRUD methods to a sync host. An `insert` with an `intention` sends the same operation each time it is repeated. An `update` or a delete takes the whole row that the person saw as `from`, and sends the seen values along. An update sends those of the columns that it changes. A delete, and an update with `onlyIfUnchanged`, sends all of them. `bulkInsert` and `bulkDelete` save more than `MAX_CHANGES_PER_OPERATION` rows as several operations. |
| `MAX_CHANGES_PER_OPERATION` | The most changes that the server accepts in one operation. |
| `SeenRowChange` | Build the change of a row that a person saw, with the seen values that the server compares. |
| `createConflictActions` | Create `getRecord`, `restore`, `copyAsNew` and `getRefusedActions` for the tables of a catalog. `getRecord` reads the record of a kept version. `restore` takes that record as `from` and saves one kept value as a new edit, so a value that the person did not see is kept in turn. `copyAsNew` saves a record that the server proved to be deleted under a new ID, for the tables in `copyableTables`. Neither brings back a publication or a link. Both are ordinary saves, and each call is one click. `getRefusedActions` says whether a person can copy a record of a refused edit, apply their text to it again, or correct the edit that creates it. |
| `getCopyDraftFromKeptVersion` | Turn a kept version of a whole deleted record into a draft for `copyAsNew`. |
| `WritePolicy` | Say whether a person can set a column of the catalog on a new row, or change it on a row that exists. |
| `watchTables` | Call a function whenever one of some tables may hold different rows. Returns a function that stops it. |
| `refreshTables` | Tell the watchers of the changed tables to refresh. Pass it to `SyncHost.observe`. |
| `createLocalCrudClient` | Create a model client whose records stay on this computer. |
| `LocalStoreError` | Identify a call that a local store refused, by its `code`. |
| `SyncBindError`, `isSyncBindError` | Construct or identify a binding failure. |
| `getSyncOperationOutcomeFromState`, `SYNC_OPERATION_OUTCOME_BY_STATE` | Map queue states to caller-facing operation outcomes. |
| `getSyncPendingOutcomesFromStatusPayload` | Read pending operation outcomes from a host status payload. |

## Types

| Exports | Use |
| --- | --- |
| `Catalog`, `CatalogColumn`, `CatalogScope`, `CatalogTable`, `ColumnWritePolicy` | Describe the generated local schema and its access metadata. |
| `ClientSpec`, `SchemaColumn`, `SchemaFacts`, `SchemaForeignKey`, `SchemaRelation` | Supply factory and database facts to catalog discovery. |
| `ConflictActions`, `ConflictActionsConfig`, `ConflictRows` | Describe what an app says about its tables to restore and copy their records. |
| `RefusedDraft`, `RefusedAction`, `CopyDraft` | Describe what a person wrote in one record of a refused edit, and what they can do with it. |
| `ClientCase`, `ClientCaseAdapter`, `ClientCaseName` | Describe the generated checks and the adapter that runs them. |
| `SyncCrudFunctions`, `SyncCrudSpec`, `SyncCrudSpecTypes`, `SyncRow` | Describe the model types and CRUD surface a binding supplies. |
| `Operation`, `Read`, `SyncChange`, `SyncFilterOp`, `SyncHost`, `SyncReceipt`, `SyncWhereFilters` | Describe requests, filters, and receipts at the host boundary. |
| `SyncOperationOutcome`, `SyncOperationState`, `SyncPendingOutcome`, `SyncPendingOutcomeReader` | Describe queued operations and their outcomes. |
| `WebSaveSender`, `WebSaveRequest` | Declare the function that sends the saves of an app's web pages to `sync_apply`, as a constant of this type. The app's check for data calls that bypass the sync layer accepts `rpc("sync_apply", ...)`, with the name as a string literal, inside every variable declared with it. It does not check that there is only one, or who calls it. |
| `LocalSpec`, `LocalRecords`, `LocalCrud` | Describe a model to `createLocalCrudClient`, the rows its own queries and mutations work on, and the resulting client. |
| `LocalStore`, `LocalOwner`, `LocalScope`, `LocalRecord`, `LocalFileStore`, `LocalStoreErrorCode` | Implement storage for local records. |
| `SyncBindErrorCode`, `SyncBindErrorOptions` | Describe binding failure codes and diagnostic fields. `row_already_exists` means that an insert found its record on this computer, for example because an earlier attempt stored it. `operation_refused` means that the server refused an earlier attempt with the same intention: that edit stays in the queue, and the same data needs a new intention. It is reported whatever the reason was, also `id_reused`, because the local queue does not keep the reason. |

## Records for this computer only

`createLocalCrudClient(spec, store)` gives a model the same client methods as a synced one, except that `update` and `delete` take an `id` and `bulkDelete` takes `ids`. Nobody else can change these records, so there is no need to say what the person saw. The client receives no sync host, so its writes cannot become operations.

The app supplies the `LocalStore`. A store is opened for one owner, a project and a person, and has six calls: `read`, `write`, `update`, `list`, `remove` and `removeAll`. Apart from the two exceptions below, it must:

- refuse a write for anybody else, or while nobody is signed in;
- never return another person's records;
- treat a scope without a workspace as all of the owner's records;
- run `update` as one step that no other tab or window can interrupt;
- reject when the storage fails, and return `undefined` only for an absent record.

A store that can answer without waiting, such as a browser's local storage, also has `readNow`.

A store that keeps no bytes supplies `files`. The client then puts a file ID in each of the spec's `byteFields`.

Two stores of the web app, in `src/clients/localRecords/`, each make one exception to these rules:

- `createDexieLocalStore.ts` shares `LocalDataset` rows by key, because a browser keeps one copy of a dataset's file. `read`, `write`, `update` and `remove` reach such a row whoever it names, and the server decides which datasets a person can open. `list` and `removeAll` cover only the owner's rows.
- `createBrowserStorageLocalStore.ts` refuses a scope without a workspace with `unsupported_operation`, because the workspace is part of the name of every record it keeps.
