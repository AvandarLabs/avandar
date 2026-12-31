# @avandar/sync

Discovers registered CRUD clients and uses their catalog to generate local SQLite schema and standard client contract checks.

## Runtime exports

| Export | Use |
| --- | --- |
| `register` | Record a client specification during isolated discovery. |
| `collect` | Join the registered clients with checked-in schema facts. |
| `generateTables` | Generate deterministic SQLite DDL from a catalog. |
| `standardCases` | Generate runnable and pending contract cases for standard clients. |
| `bindCrud` | Bind model CRUD methods to a sync host. |
| `SyncBindError`, `isSyncBindError` | Construct or identify a binding failure. |
| `getSyncOperationOutcomeFromState`, `SYNC_OPERATION_OUTCOME_BY_STATE` | Map queue states to caller-facing operation outcomes. |
| `getSyncPendingOutcomesFromStatusPayload` | Read pending operation outcomes from a host status payload. |

## Types

| Exports | Use |
| --- | --- |
| `Catalog`, `CatalogColumn`, `CatalogScope`, `CatalogTable`, `ColumnWritePolicy` | Describe the generated local schema and its access metadata. |
| `ClientSpec`, `SchemaColumn`, `SchemaFacts`, `SchemaForeignKey`, `SchemaRelation` | Supply factory and database facts to catalog discovery. |
| `ClientCase`, `ClientCaseAdapter`, `ClientCaseName` | Describe the generated checks and the adapter that runs them. |
| `SyncCrudFunctions`, `SyncCrudSpec`, `SyncCrudSpecTypes`, `SyncRow` | Describe the model types and CRUD surface a binding supplies. |
| `Operation`, `Read`, `SyncChange`, `SyncFilterOp`, `SyncHost`, `SyncReceipt`, `SyncWhereFilters` | Describe requests, filters, and receipts at the host boundary. |
| `SyncOperationOutcome`, `SyncOperationState`, `SyncPendingOutcome`, `SyncPendingOutcomeReader` | Describe queued operations and their outcomes. |
| `SyncBindErrorCode`, `SyncBindErrorOptions` | Describe binding failure codes and diagnostic fields. |
