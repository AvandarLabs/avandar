import { assertIsDefined, objectKeys } from "@avandar/utils";
import { withSupabaseClient } from "@clients/mixins/withSupabaseClient.ts";
import { createModelCrudClient } from "@clients/ModelCrudClient/createModelCrudClient.ts";
import { getKeyFromSeenRow } from "@clients/ModelCrudClient/getKeyFromSeenRow.ts";
import {
  buildInsertSqlFromRows,
  buildOrderByClauseFromColumns,
  buildQuotedSqlIdentifier,
  buildWhereClauseFromFilters,
  serializeRowValues,
} from "@clients/SqliteCrudClient/SqliteSqlHelpers.ts";
import type { ILogger } from "@avandar/logger";
import type { ModelCrudParserRegistry } from "@clients/makeParserRegistry/makeParserRegistry.ts";
import type { ClientReturningOnlyPromises } from "@clients/ModelCrudClient/ModelCrudClient.types.ts";
import type { ModelCrudFunctions } from "@clients/ModelCrudClient/ModelCrudFunctions.types.ts";
import type { RegisteredSupabaseDatabase } from "@clients/Register.types.ts";
import type { SqliteTransport } from "@clients/SqliteCrudClient/SqliteTransport.types.ts";
import type {
  AnySupabaseCrudModelSpec,
  SupabaseCrudClient,
} from "@clients/SupabaseCrudClient/SupabaseCrudClient.types.ts";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { EmptyObject } from "type-fest";

type SqliteTableContext = {
  pk: string;
  table: string;
  sqliteTransport: SqliteTransport;
};

async function _sqliteGetById<M extends AnySupabaseCrudModelSpec>({
  ctx,
  id,
}: {
  ctx: Readonly<SqliteTableContext>;
  id: M["modelPrimaryKeyType"] | null | undefined;
}): Promise<M["DBRead"] | undefined> {
  if (id === undefined || id === null) {
    return undefined;
  }
  const { rows } = await ctx.sqliteTransport.query({
    sql: `select * from ${ctx.table} where ${buildQuotedSqlIdentifier(ctx.pk)} = ? limit 1`,
    params: [id as unknown],
  });
  return (rows[0] as M["DBRead"] | undefined) ?? undefined;
}

async function _sqliteGetPage<M extends AnySupabaseCrudModelSpec>({
  ctx,
  params,
}: {
  ctx: Readonly<SqliteTableContext>;
  params: Parameters<ModelCrudFunctions<M>["getPage"]>[0];
}): Promise<Array<M["DBRead"]>> {
  const { where, params: bindings } = buildWhereClauseFromFilters(params.where);
  const offset = params.pageNum * params.pageSize;
  const sql = `select * from ${ctx.table}${where}${buildOrderByClauseFromColumns(params.orderBy)} limit ? offset ?`;
  const { rows } = await ctx.sqliteTransport.query({
    sql,
    params: [...bindings, params.pageSize, offset],
  });
  return rows as Array<M["DBRead"]>;
}

async function _sqliteInsert<M extends AnySupabaseCrudModelSpec>({
  ctx,
  params,
}: {
  ctx: Readonly<SqliteTableContext>;
  params: Parameters<ModelCrudFunctions<M>["insert"]>[0];
}): Promise<M["DBRead"]> {
  const row = serializeRowValues(params.data as Record<string, unknown>);
  const cols = objectKeys(row);
  const sql = buildInsertSqlFromRows({
    table: ctx.table,
    cols,
    pk: ctx.pk,
    upsert: false,
    onConflict: undefined,
  });
  const { rows } = await ctx.sqliteTransport.query({
    sql,
    params: cols.map((col) => {
      return row[col];
    }),
  });
  const returned = rows[0];
  assertIsDefined(returned, "insert returned no row");
  return returned as M["DBRead"];
}

async function _sqliteBulkInsert<M extends AnySupabaseCrudModelSpec>({
  ctx,
  params,
}: {
  ctx: Readonly<SqliteTableContext>;
  params: Parameters<ModelCrudFunctions<M>["bulkInsert"]>[0];
}): Promise<Array<M["DBRead"]>> {
  if (params.data.length === 0) {
    return [];
  }
  const allRows = params.data.map((rowData) => {
    return serializeRowValues(rowData as Record<string, unknown>);
  });
  // Take column set from the first row; assume every row in a bulkInsert has
  // the same shape (matches Postgres + Supabase semantics).
  const cols = objectKeys(allRows[0]!);
  const placeholders = `(${cols
    .map(() => {
      return "?";
    })
    .join(", ")})`;
  const valuesClause = allRows
    .map(() => {
      return placeholders;
    })
    .join(", ");
  const sql = buildInsertSqlFromRows({
    table: ctx.table,
    cols,
    pk: ctx.pk,
    valuesClause,
    upsert: params.upsert ?? false,
    onConflict: params.onConflict,
  });
  const bindings = allRows.flatMap((row) => {
    return cols.map((col) => {
      return row[col];
    });
  });
  const { rows } = await ctx.sqliteTransport.query({ sql, params: bindings });
  return rows as Array<M["DBRead"]>;
}

async function _sqliteUpdate<M extends AnySupabaseCrudModelSpec>({
  ctx,
  params,
}: {
  ctx: Readonly<SqliteTableContext>;
  params: Parameters<ModelCrudFunctions<M>["update"]>[0];
}): Promise<M["DBRead"]> {
  const { from, onlyIfUnchanged } = params;
  const key = getKeyFromSeenRow({ from, primaryKey: ctx.pk, onlyIfUnchanged });
  const row = serializeRowValues(params.data as Record<string, unknown>);
  const cols = objectKeys(row);
  if (cols.length === 0) {
    // No-op update; just read the current row back.
    const { rows } = await ctx.sqliteTransport.query({
      sql: `select * from ${ctx.table} where ${buildQuotedSqlIdentifier(ctx.pk)} = ? limit 1`,
      params: [key],
    });
    const back = rows[0];
    assertIsDefined(back, `update found no row with ${ctx.pk}=${key}`);
    return back as M["DBRead"];
  }
  const setClause = cols
    .map((col) => {
      return `${buildQuotedSqlIdentifier(col)} = ?`;
    })
    .join(", ");
  const sql = `update ${ctx.table} set ${setClause} where ${buildQuotedSqlIdentifier(ctx.pk)} = ? returning *`;
  const { rows } = await ctx.sqliteTransport.query({
    sql,
    params: [
      ...cols.map((col) => {
        return row[col];
      }),
      key,
    ],
  });
  const updated = rows[0];
  assertIsDefined(updated, `update found no row with ${ctx.pk}=${key}`);
  return updated as M["DBRead"];
}

async function _sqliteGetCount<M extends AnySupabaseCrudModelSpec>({
  ctx,
  params,
}: {
  ctx: Readonly<SqliteTableContext>;
  params: Parameters<ModelCrudFunctions<M>["getCount"]>[0];
}): Promise<number> {
  const { where, params: bindings } = buildWhereClauseFromFilters(params.where);
  const { rows } = await ctx.sqliteTransport.query({
    sql: `select count(*) as _count from ${ctx.table}${where}`,
    params: bindings,
  });
  return (rows[0]?._count ?? 0) as number;
}

async function _sqliteBulkDelete<M extends AnySupabaseCrudModelSpec>({
  ctx,
  from,
}: {
  ctx: Readonly<SqliteTableContext>;
  from: ReadonlyArray<M["DBRead"]>;
}): Promise<void> {
  if (from.length === 0) {
    return;
  }
  const keys = from.map((row) => {
    return getKeyFromSeenRow({ from: row, primaryKey: ctx.pk });
  });
  const placeholders = keys
    .map(() => {
      return "?";
    })
    .join(", ");
  await ctx.sqliteTransport.run({
    sql: `delete from ${ctx.table} where ${buildQuotedSqlIdentifier(ctx.pk)} in (${placeholders})`,
    params: keys,
  });
}

function _buildSqliteCrudFunctions<M extends AnySupabaseCrudModelSpec>(
  ctx: Readonly<SqliteTableContext>,
): ModelCrudFunctions<M> {
  return {
    getById: (params) => {
      return _sqliteGetById<M>({ ctx, id: params.id });
    },
    getCount: (params) => {
      return _sqliteGetCount<M>({ ctx, params });
    },
    getPage: (params) => {
      return _sqliteGetPage<M>({ ctx, params });
    },
    insert: (params) => {
      return _sqliteInsert<M>({ ctx, params });
    },
    bulkInsert: (params) => {
      return _sqliteBulkInsert<M>({ ctx, params });
    },
    update: (params) => {
      return _sqliteUpdate<M>({ ctx, params });
    },
    delete: async ({ from, onlyIfUnchanged }) => {
      const key = getKeyFromSeenRow({
        from,
        primaryKey: ctx.pk,
        onlyIfUnchanged,
      });
      await ctx.sqliteTransport.run({
        sql: `delete from ${ctx.table} where ${buildQuotedSqlIdentifier(ctx.pk)} = ?`,
        params: [key],
      });
    },
    bulkDelete: (params) => {
      return _sqliteBulkDelete<M>({ ctx, from: params.from });
    },
  };
}

type CreateSqliteCrudClientOptions<
  M extends AnySupabaseCrudModelSpec,
  ExtendedQueriesClient extends ClientReturningOnlyPromises,
  ExtendedMutationsClient extends ClientReturningOnlyPromises,
> = {
  modelName: M["modelName"];
  tableName: M["tableName"];
  parsers: ModelCrudParserRegistry<M>;
  dbTablePrimaryKey: M["dbTablePrimaryKey"];
  queries?: (config: {
    clientLogger: ILogger;
    dbClient: SupabaseClient<RegisteredSupabaseDatabase>;
    parsers: ModelCrudParserRegistry<M>;
  }) => ExtendedQueriesClient;
  mutations?: (config: {
    clientLogger: ILogger;
    dbClient: SupabaseClient<RegisteredSupabaseDatabase>;
    parsers: ModelCrudParserRegistry<M>;
  }) => ExtendedMutationsClient;
  dbClient: SupabaseClient<RegisteredSupabaseDatabase>;
  /**
   * How to reach the SQLite database. Injected so this package carries no
   * dependency on any particular IPC or driver.
   */
  sqliteTransport: SqliteTransport;
};

/**
 * SQLite-backed CRUD client for the Electrobun desktop shell. Mirrors
 * the public surface of {@link createSupabaseCrudClient} so callers can
 * be branched between the two by `createRdbCrudClient` without
 * recompiling consumers.
 *
 * Reads and writes go through the typed IPC bridge to the Bun-main
 * process (`apps/desktop/main/ipc/rdb.ts`), which holds the only
 * `bun:sqlite` handle. The escape-hatch `queries` and `mutations`
 * factories still receive the live `SupabaseClient`: for now, those
 * custom functions target Supabase REST on both web and desktop, and
 * the sync engine will eventually route them through the local mirror.
 *
 * Known limitations:
 * - JSON-typed columns (`config`, `metadata`, `filter`) are
 *   stringified on write but returned as raw strings on read; model
 *   parsers must coerce when they consume them.
 * - Boolean-typed columns come back from bun:sqlite as integer 0/1.
 *
 * @param options - Same shape as `createSupabaseCrudClient`'s options.
 *   `dbClient` is required because the escape hatches expect a Supabase
 *   handle and because consumers reach `.getDb()` for ad-hoc Supabase
 *   calls.
 */
export function createSqliteCrudClient<
  M extends AnySupabaseCrudModelSpec,
  ExtendedQueriesClient extends ClientReturningOnlyPromises = EmptyObject,
  ExtendedMutationsClient extends ClientReturningOnlyPromises = EmptyObject,
>(
  options: CreateSqliteCrudClientOptions<
    M,
    ExtendedQueriesClient,
    ExtendedMutationsClient
  >,
): SupabaseCrudClient<M, ExtendedQueriesClient, ExtendedMutationsClient> {
  const { parsers, queries, mutations, dbClient } = options;
  const ctx: SqliteTableContext = {
    pk: String(options.dbTablePrimaryKey),
    table: buildQuotedSqlIdentifier(String(options.tableName)),
    sqliteTransport: options.sqliteTransport,
  };
  const modelClient = createModelCrudClient({
    modelName: options.modelName,
    parsers,
    additionalQueries: (config) => {
      return (queries?.({ ...config, dbClient, parsers }) ??
        {}) as ExtendedQueriesClient;
    },
    additionalMutations: (config) => {
      return (mutations?.({ ...config, dbClient, parsers }) ??
        {}) as ExtendedMutationsClient;
    },
    crudFunctions: _buildSqliteCrudFunctions<M>(ctx),
  });

  /* oxlint-disable-next-line avandar/no-double-assertion --
     The mixin's Module type does not declare the parsers and CRUD members that
     SupabaseCrudClient adds at runtime, so TypeScript cannot relate the two. */
  return modelClient.mixin(
    withSupabaseClient(dbClient),
  ) as unknown as SupabaseCrudClient<
    M,
    ExtendedQueriesClient,
    ExtendedMutationsClient
  >;
}
