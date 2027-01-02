# @avandar/clients

Typed CRUD client primitives. Provides:

- A base `ServiceClient` module — the lowest-level client primitive (just a
  named module). All other client builders extend it.
- A generic `ModelCrudClient` — a database-agnostic CRUD client for any
  data model. Defines the standard interface (`getById`, `getAll`,
  `getPage`, `insert`, `update`, `delete`, etc.) that `@avandar/query-hooks`'s
  `withQueryHooks` knows how to wrap.
- A `SupabaseCrudClient` — a concrete Supabase implementation of the
  generic CRUD client, with table-name-aware types pulled from a registered
  database type.
- A `makeParserRegistry` builder for translating between database row
  variants and frontend model variants.
- A `Register` interface that downstream consumers augment to register
  their Supabase `Database` type.

This package separates *what a model client does* (CRUD operations) from
*where the data lives* (Supabase, an HTTP API, an in-memory store, etc.).

ESM only. Requires Node 22+.

## Install

```sh
pnpm add @avandar/clients
pnpm add zod @supabase/supabase-js
```

`zod` and `@supabase/supabase-js` are peer dependencies. `zod` is required:
the parser registry is built on it and its types appear throughout the public
API. `@supabase/supabase-js` is a peer because you pass a live `SupabaseClient`
across the API boundary, so it must be a single shared copy.

## Usage

```ts
import {
  createServiceClient,
  createSupabaseCrudClient,
  makeParserRegistry,
} from "@avandar/clients";

// Register your Supabase Database type once, anywhere in the codebase
declare module "@avandar/clients" {
  interface Register {
    supabaseDatabase: Database;
  }
}

const userParsers = makeParserRegistry<UserCrudSpec>().build({
  modelName: "User",
  DBReadSchema: UserDBReadSchema,
  fromDBReadToModelRead: (db) => ({ id: db.id, name: db.full_name }),
  fromModelInsertToDBInsert: (m) => ({ full_name: m.name }),
  fromModelUpdateToDBUpdate: (m) => ({ full_name: m.name }),
});

const UserClient = createSupabaseCrudClient({
  modelName: "User",
  tableName: "users",
  dbTablePrimaryKey: "id",
  parsers: userParsers,
  dbClient: supabase,
});

const users = await UserClient.getAll();
const user = await UserClient.getById({ id: "..." });
```

---

## Service client

The base building block. Every client in this package is composed on top of
a `ServiceClient`.

### `createServiceClient(clientName)`

Creates a named `@avandar/modules` module with a single member,
`getClientName()`. By convention `clientName` ends in `"Client"`.

| Type            | Description                                              |
| --------------- | -------------------------------------------------------- |
| `ServiceClient` | The module type returned by `createServiceClient`        |

---

## Model CRUD client

A database-agnostic CRUD client for any model. Implementers provide the
low-level `crudFunctions` (one function per CRUD operation, working in
"DB" types) and parsers (converting between DB and frontend model types).
The client exposes a high-level surface in frontend model types.

### `createModelCrudClient(options)`

Builds a `ModelCrudClient<M>`, for a model whose records other people can change
too. An update and a delete take the record that the person saw, not its ID.

| Option                  | Description                                                                       |
| ----------------------- | --------------------------------------------------------------------------------- |
| `modelName`             | Model name (used to brand the client and log lines)                               |
| `parsers`               | A parser registry from `makeParserRegistry`                                       |
| `crudFunctions`         | The implementation of each CRUD operation against the data store                  |
| `defaultGetAllBatchSize`| Page size used by `getAll` to paginate (default `500`)                            |
| `additionalQueries`     | Extra query functions merged into the client; eligible for auto-generated hooks   |
| `additionalMutations`   | Extra mutation functions merged into the client; eligible for auto-generated hooks |

The returned client exposes the following methods (all return promises):

| Method                   | Description                                                       |
| ------------------------ | ----------------------------------------------------------------- |
| `getById({ id })`        | Single read by primary key. `id` may be nullish (returns `undefined`) |
| `getCount({ where? })`   | Total row count matching the filter                               |
| `getPage({ where?, orderBy?, pageSize, pageNum })` | One page of rows plus pagination metadata         |
| `getAll({ where?, batchSize? })`         | All rows, internally paginated                    |
| `getOne({ where? })`     | First row matching the filter                                     |
| `insert({ data, intention? })` | Insert a single row. Repeating it with the same `intention` (from `beginIntention` in `@avandar/utils`) creates no second row, if the client's `crudFunctions` support it. Those of the Supabase and SQLite clients ignore it |
| `bulkInsert({ data[], upsert?, onConflict? })` | Insert (or upsert) many rows. A data store that accepts only so many at once gets them in parts. If one part fails, the earlier ones stay saved |
| `update({ from, data, onlyIfUnchanged? })` | Update a single row. `from` is the record as it was when the person began the edit, also if a newer copy has arrived since. Its key names the row |
| `delete({ from, onlyIfUnchanged? })`     | Delete a single row, named by the record that the person saw |
| `bulkDelete({ from[] })` | Delete many rows, named by the records that the person saw. It is sent in parts like `bulkInsert` |
| `parsers`                | The parser registry                                               |
| `crudFunctions`          | The raw CRUD functions, in case direct DB-type access is needed   |

`onlyIfUnchanged` refuses the write if any field of the record is different now.
The Supabase and SQLite clients cannot check that, so they throw.

### `createLocalModelCrudClient(options)`

Builds a `LocalModelCrudClient<M>`, for a model whose records exist only on this
computer. It takes the same options. Its methods are the same too, except the
ones below. Nobody else can change a record, so an ID is enough to change it,
and an insert may replace it.

| Method                   | Description          |
| ------------------------ | -------------------- |
| `insert({ data, upsert?, onConflict? })` | Insert (or upsert) a single row |
| `update({ id, data })`   | Update a single row  |
| `delete({ id })`         | Delete a single row  |
| `bulkDelete({ ids[] })`  | Delete many rows     |

### Types

| Type                          | Description                                                                |
| ----------------------------- | -------------------------------------------------------------------------- |
| `CrudModelSpec`               | Generic spec: `modelName`, `modelPrimaryKeyType`, plus `DBRead`/`DBInsert`/`DBUpdate` and `Read`/`Insert`/`Update` shapes |
| `ModelCrudClient<M>`          | The full client surface for a given `CrudModelSpec`                        |
| `LocalModelCrudClient<M>`     | The same for a model whose records exist only on this computer             |
| `ClientReturningOnlyPromises` | Record shape required for `additionalQueries` and `additionalMutations`    |
| `UpsertOptions`               | `{ upsert?, onConflict? }` of `bulkInsert`, and of `insert` on a local client |

---

## Supabase CRUD client

A concrete CRUD client backed by Supabase. Reads `DBRead`/`DBInsert`/
`DBUpdate` from the database type registered through the `Register`
interface, so callers only need to declare frontend model types.

### `createSupabaseCrudClient(options)`

| Option              | Description                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------ |
| `modelName`         | Model name                                                                                 |
| `tableName`         | Supabase table name (typed against the registered database)                                |
| `dbTablePrimaryKey` | Primary key column name (typed against the table row)                                      |
| `parsers`           | Parser registry from `makeParserRegistry`                                                  |
| `dbClient`          | A `SupabaseClient<RegisteredSupabaseDatabase>` instance                                    |
| `queries?`          | Builder that returns extra promise-returning query functions; receives `dbClient`, parsers, logger |
| `mutations?`        | Builder that returns extra promise-returning mutation functions; same arguments            |

The returned client extends `ModelCrudClient` with `setDBClient(newClient)`
for swapping out the underlying Supabase client (used to seed data with an
admin client during tests).

### `withSupabaseClient(client, initializer)`

Lower-level helper used internally to attach a `setDBClient` method to any
`ServiceClient`. Exposed in case you need to build a Supabase-aware client
without using the full CRUD machinery.

### Types

| Type                  | Description                                                              |
| --------------------- | ------------------------------------------------------------------------ |
| `SupabaseCrudModelSpec` | Wrapper that derives DB types from the registered Supabase `Database`  |
| `WithSupabaseClient`  | A `ServiceClient` augmented with `setDBClient`                           |

---

## SQLite CRUD client

`createSqliteCrudClient` mirrors the public surface of
`createSupabaseCrudClient` so callers can be branched between the two without
changing consumer code. It is used for local-first / desktop setups where reads
and writes hit a local SQLite mirror.

It does **not** know how to reach your database. You inject a transport, which
keeps this package free of any particular IPC layer or driver and lets the
client work against Electrobun IPC, better-sqlite3, a remote endpoint, or a
fake in tests:

```ts
import type { SqliteTransport } from "@avandar/clients";

const transport: SqliteTransport = {
  query: ({ sql, params }) => runReturningRows(sql, params),
  run: ({ sql, params }) => runReturningNothing(sql, params),
};

const WidgetClient = createSqliteCrudClient({
  modelName: "Widget",
  tableName: "widgets",
  dbTablePrimaryKey: "id",
  parsers: widgetParsers,
  dbClient,
  transport,
});
```

| Type              | Description                                            |
| ----------------- | ------------------------------------------------------ |
| `SqliteTransport` | `{ query, run }`, both taking `{ sql, params }`         |

Known limitations: JSON-typed columns are stringified on write but returned as
raw strings on read, and boolean columns come back as integer 0/1. Model
parsers must coerce both.

---

## Parser registry

### `makeParserRegistry<M>().build(config)`

Builds a `ModelCrudParserRegistry<M>` from:

- a Zod schema for `DBRead` rows (validated on every read),
- a `fromDBReadToModelRead` parser,
- a `fromModelInsertToDBInsert` parser,
- a `fromModelUpdateToDBUpdate` parser.

The builder hardens each parser:

- `fromDBReadToModelRead` first runs the Zod schema with a per-model error
  map.
- `fromModelInsert` / `fromModelUpdate` strip any keys not present in the
  DB schema (Supabase rejects unknown keys) and remove `undefined` values
  that may have been re-introduced by the `pick`.

| Type                     | Description                                              |
| ------------------------ | -------------------------------------------------------- |
| `ModelCrudParserRegistry`| The shape returned from `.build(...)`                    |

---

## Register interface

`Register` is an empty interface intended for declaration-merging by the
consumer.

```ts
import type { Database } from "./database.types";

declare module "@avandar/clients" {
  interface Register {
    supabaseDatabase: Database;
  }
}
```

Once registered, `tableName`, `DBRead`, `DBInsert`, and `DBUpdate` types
flow through `createSupabaseCrudClient` automatically.

| Type       | Description                                                  |
| ---------- | ------------------------------------------------------------ |
| `Register` | Augmentation target for registering a Supabase `Database`    |

## License

MIT
