import { SeenRowChange, SyncBindError } from "@avandar/sync";
import { excludeUndefinedShallow, omit } from "@avandar/utils";
import { ApplyOnServer } from "$/RdbCrudClient/ApplyOnServer/ApplyOnServer.ts";
import type { RdbCrudFunctions } from "$/RdbCrudClient/RdbCrudClient.types.ts";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types.ts";
import type { AnySupabaseCrudModelSpec } from "@avandar/clients";
import type { SyncChange, SyncRow } from "@avandar/sync";

/**
 * The database sets this column on every change, so a row can have another
 * time than the person saw while all that they saw is the same.
 */
const CHANGE_TIME_COLUMN = "updated_at";

type WebSaveContext = Readonly<{
  tableName: string;
  primaryKey: string;
  dbClient: AvaSupabaseDBClient;
}>;

/** Returns the workspace of rows that are saved together, if they have one. */
function _getWorkspaceId(rows: readonly SyncRow[]): string | undefined {
  const workspaceId = rows[0]?.workspace_id;
  return typeof workspaceId === "string" ? workspaceId : undefined;
}

/** Inserts rows under their own keys, or under new ones if they have none. */
function _insertRows(
  options: Readonly<{
    ctx: WebSaveContext;
    rows: readonly SyncRow[];
    operationId?: string;
  }>,
): Promise<SyncRow[]> {
  const { ctx, rows, operationId } = options;
  const changes = rows.map((row): SyncChange => {
    const key = String(row[ctx.primaryKey] ?? crypto.randomUUID());
    return {
      table: ctx.tableName,
      key,
      kind: "insert",
      data: { ...excludeUndefinedShallow(row), [ctx.primaryKey]: key },
    };
  });
  return ApplyOnServer.apply({
    dbClient: ctx.dbClient,
    tableName: ctx.tableName,
    workspaceId: _getWorkspaceId(rows),
    changes,
    operationId,
  });
}

async function _updateRow(
  options: Readonly<{
    ctx: WebSaveContext;
    from: SyncRow;
    data: SyncRow;
    onlyIfUnchanged?: boolean;
  }>,
): Promise<SyncRow> {
  const { ctx, from, onlyIfUnchanged } = options;
  const data = excludeUndefinedShallow(options.data);
  if (Object.keys(data).length === 0) {
    throw new SyncBindError({
      code: "invalid_input",
      message: "Update must specify at least one column.",
      table: ctx.tableName,
    });
  }
  const [row] = await ApplyOnServer.apply({
    dbClient: ctx.dbClient,
    tableName: ctx.tableName,
    workspaceId: _getWorkspaceId([from]),
    changes: [
      SeenRowChange.makeUpdate({ ctx, from, data, onlyIfUnchanged }),
    ],
  });
  return row!;
}

async function _deleteRows(
  options: Readonly<{
    ctx: WebSaveContext;
    rows: readonly SyncRow[];
    onlyIfUnchanged?: boolean;
  }>,
): Promise<void> {
  const { ctx, rows, onlyIfUnchanged } = options;
  await ApplyOnServer.apply({
    dbClient: ctx.dbClient,
    tableName: ctx.tableName,
    workspaceId: _getWorkspaceId(rows),
    changes: rows.map((row) => {
      return SeenRowChange.makeDelete({
        ctx,
        from: omit(row, CHANGE_TIME_COLUMN),
        onlyIfUnchanged,
      });
    }),
  });
}

/** Builds the functions that add records. */
function _createInsertFunctions<M extends AnySupabaseCrudModelSpec>({
  ctx,
  restFunctions,
}: Readonly<{
  ctx: WebSaveContext;
  restFunctions: RdbCrudFunctions<M>;
}>): Pick<RdbCrudFunctions<M>, "insert" | "bulkInsert"> {
  return {
    insert: async ({ data, intention }) => {
      const [row] = await _insertRows({
        ctx,
        rows: [data],
        operationId: intention?.operationId,
      });
      return row as M["DBRead"];
    },
    bulkInsert: async (params) => {
      return params.upsert
        ? restFunctions.bulkInsert(params)
        : ((await _insertRows({ ctx, rows: params.data })) as Array<
            M["DBRead"]
          >);
    },
  };
}

/**
 * Builds the CRUD functions of a web page. They read through Supabase REST and
 * save through `ApplyOnServer`, so that the server compares a change with what
 * the person saw. A `bulkInsert` with `upsert` still goes to REST, because the
 * server function cannot find a record by anything but its key.
 */
export function createWebCrudFunctions<
  M extends AnySupabaseCrudModelSpec,
>(
  options: Readonly<{
    tableName: M["tableName"];
    dbTablePrimaryKey: M["dbTablePrimaryKey"];
    dbClient: AvaSupabaseDBClient;
    restFunctions: RdbCrudFunctions<M>;
  }>,
): RdbCrudFunctions<M> {
  const { tableName, dbTablePrimaryKey, dbClient, restFunctions } = options;
  const ctx: WebSaveContext = {
    tableName,
    primaryKey: String(dbTablePrimaryKey),
    dbClient,
  };
  return {
    ...restFunctions,
    ..._createInsertFunctions<M>({ ctx, restFunctions }),
    update: async ({ from, data, onlyIfUnchanged }) => {
      return (await _updateRow({
        ctx,
        from,
        data,
        onlyIfUnchanged,
      })) as M["DBRead"];
    },
    delete: async ({ from, onlyIfUnchanged }) => {
      await _deleteRows({ ctx, rows: [from], onlyIfUnchanged });
    },
    bulkDelete: async ({ from }) => {
      await _deleteRows({ ctx, rows: from });
    },
  };
}
