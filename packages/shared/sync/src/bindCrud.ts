// oxlint-disable-next-line no-restricted-imports -- Sync package has no alias.
import {
  assertSyncUuid,
  failSyncBind,
  getSharedWorkspaceIdFromRows,
  getSyncOperationOutcomeFromState,
  getSyncPendingOutcomesFromStatusPayload,
  isSyncBindError,
  makeCleanSyncRowFromInput,
  makeInsertChangeFromRow,
  makeSyncFiltersFromWhere,
  submitSyncOperation,
  SYNC_OPERATION_OUTCOME_BY_STATE,
  SyncBindError,
  validateSyncRows,
} from "./bindCrudHelpers.ts";
// oxlint-disable-next-line no-restricted-imports -- Sync package has no alias.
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
} from "./bindCrud.types.ts";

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

type RunGetPageOptions<M extends SyncCrudSpecTypes> = {
  ctx: Readonly<SyncBindingContext>;
  where?: SyncWhereFilters<M["DBRead"]>;
  orderBy?: ReadonlyArray<{ column: string; direction: "asc" | "desc" }>;
  pageSize: number;
  pageNum: number;
};

async function _runBulkInsert<M extends SyncCrudSpecTypes>(options: {
  ctx: Readonly<SyncBindingContext>;
  data: ReadonlyArray<M["DBInsert"]>;
  upsert?: boolean;
}): Promise<Array<M["DBRead"]>> {
  const { ctx, data, upsert } = options;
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
    return makeInsertChangeFromRow({ ctx, row });
  });
  const workspaceId = getSharedWorkspaceIdFromRows({
    ctx,
    workspaceIds: built.map((item) => {
      return item.workspaceId;
    }),
  });
  return submitSyncOperation<M["DBRead"]>({
    ctx,
    expectedCount: data.length,
    operation: {
      operationId: crypto.randomUUID(),
      ...(workspaceId !== undefined ? { workspaceId } : {}),
      changes: built.map((item) => {
        return item.change;
      }),
    },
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
  const filters = makeSyncFiltersFromWhere({ where, table: ctx.tableName });
  const order = (orderBy ?? []).map((entry) => {
    return { column: entry.column, direction: entry.direction };
  });
  const raw = await ctx.host.request({
    table: ctx.tableName,
    ...(filters.length > 0 ? { filters } : {}),
    ...(order.length > 0 ? { orderBy: order } : {}),
    limit: pageSize,
    offset: pageNum * pageSize,
  });
  return validateSyncRows<M["DBRead"]>({ rows: raw, table: ctx.tableName });
}

async function _runGetById<M extends SyncCrudSpecTypes>(options: {
  ctx: Readonly<SyncBindingContext>;
  id: M["modelPrimaryKeyType"] | null | undefined;
}): Promise<M["DBRead"] | undefined> {
  const { ctx, id } = options;
  if (id === undefined || id === null) {
    return undefined;
  }
  const key = assertSyncUuid({
    value: id,
    label: ctx.primaryKey,
    table: ctx.tableName,
  });
  const raw = await ctx.host.request({
    table: ctx.tableName,
    filters: [{ column: ctx.primaryKey, op: { type: "eq", value: key } }],
    limit: 1,
  });
  return validateSyncRows<M["DBRead"]>({ rows: raw, table: ctx.tableName })[0];
}

async function _runGetCount<M extends SyncCrudSpecTypes>(options: {
  ctx: Readonly<SyncBindingContext>;
  where?: SyncWhereFilters<M["DBRead"]>;
}): Promise<number> {
  const { ctx, where } = options;
  const filters = makeSyncFiltersFromWhere({ where, table: ctx.tableName });
  const raw = await ctx.host.request({
    table: ctx.tableName,
    ...(filters.length > 0 ? { filters } : {}),
  });
  return validateSyncRows<M["DBRead"]>({ rows: raw, table: ctx.tableName })
    .length;
}

async function _runUpdate<M extends SyncCrudSpecTypes>(options: {
  ctx: Readonly<SyncBindingContext>;
  id: M["modelPrimaryKeyType"];
  data: M["DBUpdate"];
}): Promise<M["DBRead"]> {
  const { ctx, id, data } = options;
  const key = assertSyncUuid({
    value: id,
    label: ctx.primaryKey,
    table: ctx.tableName,
  });
  const patch = makeCleanSyncRowFromInput({ row: data, table: ctx.tableName });
  if (Object.keys(patch).length === 0) {
    failSyncBind({
      code: "invalid_input",
      message: "Update must specify at least one column.",
      table: ctx.tableName,
    });
  }
  const [row] = await submitSyncOperation<M["DBRead"]>({
    ctx,
    expectedCount: 1,
    operation: {
      operationId: crypto.randomUUID(),
      changes: [{ table: ctx.tableName, key, kind: "update", data: patch }],
    },
  });
  return row!;
}

/**
 * Binds a table's structural CRUD spec to a local `SyncHost`, producing the
 * `ModelCrudFunctions` surface without naming application tables, reading the
 * environment, or importing React.
 *
 * Use it from a client factory adapter (such as `createRdbCrudClient`) to
 * route standard CRUD reads and mutations through a local sync core.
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
  const rejectHardDelete = () => {
    return Promise.reject(
      new SyncBindError({
        code: "unsupported_operation",
        message: "Hard delete is not supported by the sync binding.",
        table: ctx.tableName,
      }),
    );
  };
  return {
    getById: async ({ id }) => {
      return _runGetById<M>({ ctx, id });
    },
    getCount: async ({ where }) => {
      return _runGetCount<M>({ ctx, where });
    },
    getPage: (params) => {
      return _runGetPage<M>({ ctx, ...params });
    },
    insert: async ({ data, upsert }) => {
      const [row] = await _runBulkInsert<M>({ ctx, data: [data], upsert });
      return row!;
    },
    bulkInsert: ({ data, upsert }) => {
      return _runBulkInsert<M>({ ctx, data, upsert });
    },
    update: async ({ id, data }) => {
      return _runUpdate<M>({ ctx, id, data });
    },
    delete: rejectHardDelete,
    bulkDelete: rejectHardDelete,
  };
}
