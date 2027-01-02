import {
  pickProps,
  promiseMapSequential,
  prop,
  propNotEq,
  splitIntoChunks,
} from "@avandar/utils";
import {
  BindCrudHelpers,
  failSyncBind,
  getSyncOperationOutcomeFromState,
  getSyncPendingOutcomesFromStatusPayload,
  isSyncBindError,
  SYNC_OPERATION_OUTCOME_BY_STATE,
} from "@sync/src/bindCrud/BindCrudHelpers.ts";
import { SyncBindError } from "@sync/src/bindCrud/SyncBindError.ts";
import { SeenRowChange } from "@sync/src/bindCrud/SeenRowChange.ts";
import type { Intention } from "@avandar/utils";
import type {
  Operation,
  Read,
  SyncBindErrorCode,
  SyncBindErrorOptions,
  SyncBindingContext,
  SyncChange,
  SyncCrudFunctions,
  SyncCrudSpec,
  SyncCrudSpecTypes,
  SyncFilterOp,
  SyncHost,
  SyncOperationOutcome,
  SyncOperationState,
  SyncPendingOutcome,
  SyncPendingOutcomeReader,
  SyncReceipt,
  SyncRow,
  SyncWhereFilters,
} from "@sync/src/bindCrud/bindCrud.types.ts";

export {
  getSyncOperationOutcomeFromState,
  getSyncPendingOutcomesFromStatusPayload,
  isSyncBindError,
  SYNC_OPERATION_OUTCOME_BY_STATE,
  SyncBindError,
};
export type {
  Operation,
  Read,
  SyncBindErrorCode,
  SyncBindErrorOptions,
  SyncChange,
  SyncCrudFunctions,
  SyncCrudSpec,
  SyncCrudSpecTypes,
  SyncFilterOp,
  SyncHost,
  SyncOperationOutcome,
  SyncOperationState,
  SyncPendingOutcome,
  SyncPendingOutcomeReader,
  SyncReceipt,
  SyncRow,
  SyncWhereFilters,
};

const DEFAULT_WORKSPACE_COLUMN = "workspace_id";

/**
 * The most changes that the server accepts in one operation. Cut a larger
 * save into parts of this size before sending it.
 */
export const MAX_CHANGES_PER_OPERATION = 1000;

type RunGetPageOptions<M extends SyncCrudSpecTypes> = {
  ctx: Readonly<SyncBindingContext>;
  where?: SyncWhereFilters<M["DBRead"]>;
  orderBy?: ReadonlyArray<{ column: string; direction: "asc" | "desc" }>;
  pageSize: number;
  pageNum: number;
};

/**
 * Saves changes in order, in operations that the server accepts. Each part is
 * saved on this computer before the next one, and none waits for the server.
 */
async function _submitInParts<DBRead extends SyncRow>(
  options: Readonly<{
    ctx: Readonly<SyncBindingContext>;
    changes: readonly SyncChange[];
    workspaceId?: string;
    /** Only for one change, because every part needs its own ID. */
    operationId?: string;
  }>,
): Promise<DBRead[]> {
  const { ctx, changes, workspaceId, operationId } = options;
  const parts = await promiseMapSequential(
    splitIntoChunks(changes, MAX_CHANGES_PER_OPERATION),
    (part) => {
      return BindCrudHelpers.submitSyncOperation<DBRead>({
        ctx,
        // A deleted row has no row to return.
        expectedCount: part.filter(propNotEq("kind", "delete")).length,
        operation: {
          operationId: operationId ?? crypto.randomUUID(),
          ...(workspaceId !== undefined ? { workspaceId } : {}),
          changes: part,
        },
      });
    },
  );
  return parts.flat();
}

async function _runBulkInsert<M extends SyncCrudSpecTypes>(options: {
  ctx: Readonly<SyncBindingContext>;
  data: ReadonlyArray<M["DBInsert"]>;
  upsert?: boolean;
  /** Names one record, so only an insert of a single row can have it. */
  intention?: Intention;
}): Promise<Array<M["DBRead"]>> {
  const { ctx, data, upsert, intention } = options;
  if (upsert === true) {
    failSyncBind({
      code: "unsupported_operation",
      message: "Upsert is not supported by the sync binding.",
      table: ctx.tableName,
    });
  }
  if (data.length === 0) {
    return [];
  }
  const built = data.map((row) => {
    return BindCrudHelpers.makeInsertChangeFromRow({
      ctx,
      row,
      recordId: intention?.recordId,
    });
  });
  const workspaceId = BindCrudHelpers.getSharedWorkspaceIdFromRows({
    ctx,
    workspaceIds: built.map(prop("workspaceId")),
  });
  return _submitInParts<M["DBRead"]>({
    ctx,
    changes: built.map(prop("change")),
    workspaceId,
    operationId: intention?.operationId,
  });
}

async function _runGetPage<M extends SyncCrudSpecTypes>(
  options: RunGetPageOptions<M>,
): Promise<Array<M["DBRead"]>> {
  const { ctx, where, orderBy, pageSize, pageNum } = options;
  if (
    !Number.isInteger(pageSize) ||
    pageSize < 0 ||
    !Number.isInteger(pageNum) ||
    pageNum < 0
  ) {
    failSyncBind({
      code: "invalid_input",
      message: "pageSize and pageNum must be non-negative integers.",
      table: ctx.tableName,
    });
  }
  const filters = BindCrudHelpers.makeSyncFiltersFromWhere({
    where,
    table: ctx.tableName,
  });
  const order = (orderBy ?? []).map(pickProps(["column", "direction"]));
  const raw = await BindCrudHelpers.sendHostRequest({
    ctx,
    request: {
      table: ctx.tableName,
      ...(filters.length > 0 ? { filters } : {}),
      ...(order.length > 0 ? { orderBy: order } : {}),
      limit: pageSize,
      offset: pageNum * pageSize,
    },
  });
  return BindCrudHelpers.validateSyncRows<M["DBRead"]>({
    rows: raw,
    table: ctx.tableName,
  });
}

async function _runGetById<M extends SyncCrudSpecTypes>(options: {
  ctx: Readonly<SyncBindingContext>;
  id: M["modelPrimaryKeyType"] | undefined;
}): Promise<M["DBRead"] | undefined> {
  const { ctx, id } = options;
  if (id === undefined) {
    return undefined;
  }
  const key = BindCrudHelpers.assertSyncUuid({
    value: id,
    label: ctx.primaryKey,
    table: ctx.tableName,
  });
  const raw = await BindCrudHelpers.sendHostRequest({
    ctx,
    request: {
      table: ctx.tableName,
      filters: [{ column: ctx.primaryKey, op: { type: "eq", value: key } }],
      limit: 1,
    },
  });
  return BindCrudHelpers.validateSyncRows<M["DBRead"]>({
    rows: raw,
    table: ctx.tableName,
  })[0];
}

async function _runGetCount<M extends SyncCrudSpecTypes>(options: {
  ctx: Readonly<SyncBindingContext>;
  where?: SyncWhereFilters<M["DBRead"]>;
}): Promise<number> {
  const { ctx, where } = options;
  const filters = BindCrudHelpers.makeSyncFiltersFromWhere({
    where,
    table: ctx.tableName,
  });
  const raw = await BindCrudHelpers.sendHostRequest({
    ctx,
    request: {
      table: ctx.tableName,
      ...(filters.length > 0 ? { filters } : {}),
    },
  });
  return BindCrudHelpers.validateSyncRows<M["DBRead"]>({
    rows: raw,
    table: ctx.tableName,
  }).length;
}

async function _runUpdate<M extends SyncCrudSpecTypes>(
  options: Readonly<{
    ctx: Readonly<SyncBindingContext>;
    from: M["DBRead"];
    data: M["DBUpdate"];
    onlyIfUnchanged?: boolean;
  }>,
): Promise<M["DBRead"]> {
  const { ctx, from, data, onlyIfUnchanged } = options;
  const patch = BindCrudHelpers.makeCleanSyncRowFromInput({
    row: data,
    table: ctx.tableName,
  });
  if (Object.keys(patch).length === 0) {
    failSyncBind({
      code: "invalid_input",
      message: "Update must specify at least one column.",
      table: ctx.tableName,
    });
  }
  const [row] = await BindCrudHelpers.submitSyncOperation<M["DBRead"]>({
    ctx,
    expectedCount: 1,
    operation: {
      operationId: crypto.randomUUID(),
      changes: [
        SeenRowChange.makeUpdate({
          ctx,
          from,
          data: patch,
          onlyIfUnchanged,
        }),
      ],
    },
  });
  return row!;
}

async function _runBulkDelete<M extends SyncCrudSpecTypes>(
  options: Readonly<{
    ctx: Readonly<SyncBindingContext>;
    from: ReadonlyArray<M["DBRead"]>;
    onlyIfUnchanged?: boolean;
  }>,
): Promise<void> {
  const { ctx, from, onlyIfUnchanged } = options;
  await _submitInParts({
    ctx,
    changes: from.map((row) => {
      return SeenRowChange.makeDelete({
        ctx,
        from: row,
        onlyIfUnchanged,
      });
    }),
  });
}

/**
 * Binds a table's structural CRUD spec to a local `SyncHost`, producing the
 * `ModelCrudFunctions` surface without naming application tables, reading the
 * environment, or importing React.
 *
 * Use it in a client factory to route reads and writes through the local sync
 * core. An update and a delete take the whole row that the person saw, so that
 * the server can notice what somebody else changed. Upserts reject with
 * `unsupported_operation`.
 *
 * `bulkInsert` and `bulkDelete` save more than `MAX_CHANGES_PER_OPERATION`
 * rows as several operations, in order, and one invalid row saves nothing. If
 * the server refuses an operation later, only its rows are undone. If one
 * cannot be saved on this computer, the call fails and the earlier ones stay
 * saved.
 */
export function bindCrud<M extends SyncCrudSpecTypes>(
  spec: Readonly<SyncCrudSpec<M>>,
  host: Readonly<SyncHost>,
): SyncCrudFunctions<M> {
  const ctx: SyncBindingContext = {
    tableName: spec.tableName,
    primaryKey: String(spec.dbTablePrimaryKey),
    workspaceColumn: spec.workspaceColumn ?? DEFAULT_WORKSPACE_COLUMN,
    host,
  };
  return {
    getById: async ({ id }) => {
      return _runGetById<M>({ ctx, id: id ?? undefined });
    },
    getCount: async ({ where }) => {
      return _runGetCount<M>({ ctx, where });
    },
    getPage: (params) => {
      return _runGetPage<M>({ ctx, ...params });
    },
    insert: async ({ data, upsert, intention }) => {
      const [row] = await _runBulkInsert<M>({
        ctx,
        data: [data],
        upsert,
        intention,
      });
      return row!;
    },
    bulkInsert: ({ data, upsert }) => {
      return _runBulkInsert<M>({ ctx, data, upsert });
    },
    update: async ({ from, data, onlyIfUnchanged }) => {
      return _runUpdate<M>({ ctx, from, data, onlyIfUnchanged });
    },
    delete: async ({ from, onlyIfUnchanged }) => {
      return _runBulkDelete<M>({ ctx, from: [from], onlyIfUnchanged });
    },
    bulkDelete: async ({ from }) => {
      return _runBulkDelete<M>({ ctx, from });
    },
  };
}
