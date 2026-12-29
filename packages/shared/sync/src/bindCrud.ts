const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEFAULT_WORKSPACE_COLUMN = "workspace_id";

/** Plain record representing one database row across the sync boundary. */
export type SyncRow = Record<string, unknown>;

/** Comparison predicate for a single column filter. */
export type SyncFilterOp =
  | { type: "eq"; value: unknown }
  | { type: "neq"; value: unknown }
  | { type: "lt"; value: unknown }
  | { type: "lte"; value: unknown }
  | { type: "gt"; value: unknown }
  | { type: "gte"; value: unknown }
  | { type: "in"; value: readonly unknown[] }
  | { type: "is_null" }
  | { type: "is_not_null" };

/** Catalog-validated read query accepted by a `SyncHost`. */
export type Read = {
  table: string;
  filters?: ReadonlyArray<{ column: string; op: SyncFilterOp }>;
  orderBy?: ReadonlyArray<{ column: string; direction: "asc" | "desc" }>;
  limit?: number;
  offset?: number;
};

/** Single row change within a sync `Operation`. */
export type SyncChange = {
  table: string;
  key: string;
  kind: "insert" | "update";
  data: SyncRow;
};

/** Atomic local write operation submitted through a `SyncHost`. */
export type Operation = {
  operationId: string;
  workspaceId?: string;
  changes: readonly SyncChange[];
};

/** Lifecycle state of a persisted operation in the local queue. */
export type SyncOperationState =
  | "waiting"
  | "sending"
  | "accepted"
  | "refused"
  | "blocked";

/**
 * Stable delivery outcome derived from a persisted queue state. Callers branch
 * on this code rather than parsing message strings.
 */
export type SyncOperationOutcome =
  | "queued_local"
  | "unconfirmed_send"
  | "confirmed_pending_pull"
  | "refused"
  | "blocked";

/** Exhaustive mapping from raw queue state to typed delivery outcome. */
export const SYNC_OPERATION_OUTCOME_BY_STATE: Readonly<
  Record<SyncOperationState, SyncOperationOutcome>
> = {
  waiting: "queued_local",
  sending: "unconfirmed_send",
  accepted: "confirmed_pending_pull",
  refused: "refused",
  blocked: "blocked",
} as const;

/** Stable error codes thrown by `bindCrud` so callers never parse messages. */
export type SyncBindErrorCode =
  | "local_commit_failed"
  | "invalid_input"
  | "unsupported_operation"
  | "host_protocol_error"
  | "transport_error";

/** Options constructing a `SyncBindError` with stable typed metadata. */
export type SyncBindErrorOptions = {
  code: SyncBindErrorCode;
  message: string;
  operationId?: string;
  table?: string;
  cause?: unknown;
};

/** Typed error raised by `bindCrud` for validation, protocol, or commit fails. */
export class SyncBindError extends Error {
  readonly code: SyncBindErrorCode;
  readonly operationId: string | undefined;
  readonly table: string | undefined;

  constructor(options: Readonly<SyncBindErrorOptions>) {
    super(options.message, { cause: options.cause });
    this.name = "SyncBindError";
    this.code = options.code;
    this.operationId = options.operationId;
    this.table = options.table;
  }
}

/** Content-free pending operation outcome exposed across restarts. */
export type SyncPendingOutcome = {
  operationId: string;
  state: SyncOperationState;
  outcome: SyncOperationOutcome;
};

/** Receipt returned by a `SyncHost` after committing an operation locally. */
export type SyncReceipt = {
  operationId: string;
  seq: number;
  state: SyncOperationState;
  changeSeq: number;
  rows: readonly SyncRow[];
};

/** Typed boundary between the client CRUD binding and a local sync host. */
export type SyncHost = {
  request: (op: Read | Operation) => Promise<unknown>;
  observe: (listener: (seq: number, tables: string[]) => void) => () => void;
};

/** Structural per-column filter map accepted by bound CRUD read methods. */
export type SyncWhereFilters<Row extends SyncRow> = {
  [K in keyof Row]?: {
    eq?: Row[K] | undefined;
    in?: ReadonlyArray<Row[K] | undefined> | undefined;
    is?: null | undefined;
  };
};

/** Structural type bundle describing one CRUD model for `bindCrud`. */
export type SyncCrudSpecTypes = {
  modelName: string;
  tableName: string;
  dbTablePrimaryKey: PropertyKey;
  modelPrimaryKeyType: string | number | ReadonlyArray<string | number>;
  DBRead: SyncRow;
  DBInsert: SyncRow;
  DBUpdate: SyncRow;
  Read: unknown;
  Insert: unknown;
  Update: unknown;
};

/** Structural CRUD model spec consumed by `bindCrud`. */
export type SyncCrudSpec<M extends SyncCrudSpecTypes> = {
  modelName: M["modelName"];
  tableName: M["tableName"];
  dbTablePrimaryKey: M["dbTablePrimaryKey"];
  parsers?: {
    fromDBReadToModelRead: (data: M["DBRead"]) => M["Read"];
    fromModelInsertToDBInsert: (data: M["Insert"]) => M["DBInsert"];
    fromModelUpdateToDBUpdate: (data: M["Update"]) => M["DBUpdate"];
  };
  workspaceColumn?: string;
};

/** CRUD function set returned by `bindCrud`, matching `ModelCrudFunctions`. */
export type SyncCrudFunctions<M extends SyncCrudSpecTypes> = {
  getById: (params: {
    id: M["modelPrimaryKeyType"] | null | undefined;
    logger?: unknown;
  }) => Promise<M["DBRead"] | undefined>;
  getCount: (params: {
    where?: SyncWhereFilters<M["DBRead"]>;
    logger?: unknown;
  }) => Promise<number | null>;
  getPage: (params: {
    where?: SyncWhereFilters<M["DBRead"]>;
    orderBy?: ReadonlyArray<{
      column: keyof M["DBRead"] & string;
      direction: "asc" | "desc";
    }>;
    pageSize: number;
    pageNum: number;
    logger?: unknown;
  }) => Promise<Array<M["DBRead"]>>;
  insert: (params: {
    data: M["DBInsert"];
    upsert?: boolean;
    onConflict?: { columnNames: string[]; ignoreDuplicates: boolean };
    logger?: unknown;
  }) => Promise<M["DBRead"]>;
  bulkInsert: (params: {
    data: ReadonlyArray<M["DBInsert"]>;
    upsert?: boolean;
    onConflict?: { columnNames: string[]; ignoreDuplicates: boolean };
    logger?: unknown;
  }) => Promise<Array<M["DBRead"]>>;
  update: (params: {
    id: M["modelPrimaryKeyType"];
    data: M["DBUpdate"];
    logger?: unknown;
  }) => Promise<M["DBRead"]>;
  delete: (params: {
    id: M["modelPrimaryKeyType"];
    logger?: unknown;
  }) => Promise<void>;
  bulkDelete: (params: {
    ids: ReadonlyArray<M["modelPrimaryKeyType"]>;
    logger?: unknown;
  }) => Promise<void>;
};

type SyncBindingContext = {
  tableName: string;
  primaryKey: string;
  workspaceColumn: string;
  host: SyncHost;
};

/** Maps a persisted queue state to its stable delivery outcome code. */
export function getSyncOperationOutcomeFromState(
  state: SyncOperationState,
): SyncOperationOutcome {
  return SYNC_OPERATION_OUTCOME_BY_STATE[state];
}

/** Type guard identifying errors thrown by `bindCrud`. */
export function isSyncBindError(error: unknown): error is SyncBindError {
  return error instanceof SyncBindError;
}

function _isPlainObject(value: unknown): value is SyncRow {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function _fail(options: Readonly<SyncBindErrorOptions>): never {
  throw new SyncBindError(options);
}

function _assertUuid(options: {
  value: unknown;
  label: string;
  table: string;
}): string {
  if (typeof options.value !== "string" || !UUID_PATTERN.test(options.value)) {
    _fail({
      code: "invalid_input",
      message: `Invalid UUID for ${options.label}.`,
      table: options.table,
    });
  }
  return options.value.toLowerCase();
}

function _stripUndefined(options: { row: unknown; table: string }): SyncRow {
  if (!_isPlainObject(options.row)) {
    _fail({
      code: "invalid_input",
      message: "Expected a plain row object.",
      table: options.table,
    });
  }
  return Object.entries(options.row).reduce<SyncRow>((acc, [key, value]) => {
    if (value !== undefined) {
      acc[key] = value;
    }
    return acc;
  }, {});
}

function _buildFilterOp(options: {
  column: string;
  operator: string;
  value: unknown;
  table: string;
}): SyncFilterOp | undefined {
  const { column, operator, value, table } = options;
  if (value === undefined) {
    return undefined;
  }
  if (operator === "eq") {
    return value === null ? { type: "in", value: [] } : { type: "eq", value };
  }
  if (operator === "in" && Array.isArray(value)) {
    return {
      type: "in",
      value: value.filter((item) => {
        return item !== undefined && item !== null;
      }),
    };
  }
  if (operator === "is" && value === null) {
    return { type: "is_null" };
  }
  _fail({
    code: "invalid_input",
    message: `Unsupported filter operator ${operator} on ${column}.`,
    table,
  });
}

function _buildFilters<Row extends SyncRow>(options: {
  where: SyncWhereFilters<Row> | undefined;
  table: string;
}): NonNullable<Read["filters"]> {
  if (!options.where) {
    return [];
  }
  return Object.entries(options.where).flatMap(([column, operatorMap]) => {
    if (!operatorMap) {
      return [];
    }
    return Object.entries(operatorMap).flatMap(([operator, value]) => {
      const op = _buildFilterOp({
        column,
        operator,
        value,
        table: options.table,
      });
      return op ? [{ column, op }] : [];
    });
  });
}

function _validateRows<DBRead extends SyncRow>(options: {
  rows: unknown;
  table: string;
  operationId?: string;
  expectedCount?: number;
}): DBRead[] {
  const { rows, table, operationId, expectedCount } = options;
  if (!Array.isArray(rows)) {
    _fail({
      code: "host_protocol_error",
      message: `Sync host on ${table} did not return a row array.`,
      operationId,
      table,
    });
  }
  if (expectedCount !== undefined && rows.length !== expectedCount) {
    _fail({
      code: "host_protocol_error",
      message: `Sync host on ${table} returned ${rows.length} rows, expected ${expectedCount}.`,
      operationId,
      table,
    });
  }
  return rows.map((row) => {
    if (!_isPlainObject(row)) {
      _fail({
        code: "host_protocol_error",
        message: `Sync host on ${table} returned a non-object row.`,
        operationId,
        table,
      });
    }
    return row as DBRead;
  });
}

function _buildInsertChange(options: {
  ctx: Readonly<SyncBindingContext>;
  row: unknown;
}): { change: SyncChange; workspaceId: string | undefined } {
  const { ctx, row } = options;
  const clean = _stripUndefined({ row, table: ctx.tableName });
  const existingKey = clean[ctx.primaryKey];
  const key =
    existingKey === undefined
      ? crypto.randomUUID()
      : _assertUuid({
          value: existingKey,
          label: ctx.primaryKey,
          table: ctx.tableName,
        });
  const data: SyncRow = { ...clean, [ctx.primaryKey]: key };
  const rawWs = data[ctx.workspaceColumn];
  const workspaceId =
    rawWs === undefined
      ? undefined
      : _assertUuid({
          value: rawWs,
          label: ctx.workspaceColumn,
          table: ctx.tableName,
        });
  return { change: { table: ctx.tableName, key, kind: "insert", data }, workspaceId };
}

function _extractHostErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) {
    return undefined;
  }
  const rawCode = (error as { code?: unknown }).code;
  return typeof rawCode === "string" ? rawCode : undefined;
}

function _classifyHostRequestError(error: unknown): {
  code: SyncBindErrorCode;
  detail: string;
} {
  const hostCode = _extractHostErrorCode(error);
  if (hostCode === "local_commit_failed") {
    return { code: "local_commit_failed", detail: "Local commit failed" };
  }
  if (
    hostCode === "invalid_input" ||
    hostCode === "invalid_request" ||
    hostCode === "forbidden_message"
  ) {
    return { code: "invalid_input", detail: "Sync host rejected input" };
  }
  if (hostCode === "transport_error") {
    return { code: "transport_error", detail: "Sync host transport failed" };
  }
  return {
    code: "host_protocol_error",
    detail: "Sync host returned an unexpected error",
  };
}

async function _submitOperation<DBRead extends SyncRow>(options: {
  ctx: Readonly<SyncBindingContext>;
  operation: Operation;
  expectedCount: number;
}): Promise<DBRead[]> {
  const { ctx, operation, expectedCount } = options;
  let raw: unknown;
  try {
    raw = await ctx.host.request(operation);
  } catch (error) {
    if (isSyncBindError(error)) {
      throw error;
    }
    const classified = _classifyHostRequestError(error);
    _fail({
      code: classified.code,
      message: `${classified.detail} on ${ctx.tableName}.`,
      operationId: operation.operationId,
      table: ctx.tableName,
      cause: error,
    });
  }
  return _validateRows<DBRead>({
    rows: _isPlainObject(raw) ? raw.rows : undefined,
    table: ctx.tableName,
    operationId: operation.operationId,
    expectedCount,
  });
}

async function _runBulkInsert<M extends SyncCrudSpecTypes>(options: {
  ctx: Readonly<SyncBindingContext>;
  data: ReadonlyArray<M["DBInsert"]>;
  upsert?: boolean;
}): Promise<Array<M["DBRead"]>> {
  const { ctx, data, upsert } = options;
  if (upsert === true) {
    _fail({
      code: "unsupported_operation",
      message: "Upsert is not supported by the sync binding.",
      table: ctx.tableName,
    });
  }
  if (data.length === 0) {
    return [];
  }
  const built = data.map((row) => {
    return _buildInsertChange({ ctx, row });
  });
  const wsIds = new Set(
    built
      .map((item) => {
        return item.workspaceId;
      })
      .filter((id): id is string => {
        return id !== undefined;
      }),
  );
  if (wsIds.size > 1) {
    _fail({
      code: "invalid_input",
      message: "All rows in bulkInsert must target the same workspace.",
      table: ctx.tableName,
    });
  }
  const [workspaceId] = [...wsIds];
  return _submitOperation<M["DBRead"]>({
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

async function _runGetPage<M extends SyncCrudSpecTypes>(options: {
  ctx: Readonly<SyncBindingContext>;
  where?: SyncWhereFilters<M["DBRead"]>;
  orderBy?: ReadonlyArray<{ column: string; direction: "asc" | "desc" }>;
  pageSize: number;
  pageNum: number;
}): Promise<Array<M["DBRead"]>> {
  const { ctx, where, orderBy, pageSize, pageNum } = options;
  if (
    !Number.isInteger(pageSize) ||
    pageSize < 0 ||
    !Number.isInteger(pageNum) ||
    pageNum < 0
  ) {
    _fail({
      code: "invalid_input",
      message: "pageSize and pageNum must be non-negative integers.",
      table: ctx.tableName,
    });
  }
  const filters = _buildFilters({ where, table: ctx.tableName });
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
  return _validateRows<M["DBRead"]>({ rows: raw, table: ctx.tableName });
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
      if (id === undefined || id === null) {
        return undefined;
      }
      const key = _assertUuid({
        value: id,
        label: ctx.primaryKey,
        table: ctx.tableName,
      });
      const raw = await ctx.host.request({
        table: ctx.tableName,
        filters: [{ column: ctx.primaryKey, op: { type: "eq", value: key } }],
        limit: 1,
      });
      return _validateRows<M["DBRead"]>({ rows: raw, table: ctx.tableName })[0];
    },
    getCount: async ({ where }) => {
      const filters = _buildFilters({ where, table: ctx.tableName });
      const raw = await ctx.host.request({
        table: ctx.tableName,
        ...(filters.length > 0 ? { filters } : {}),
      });
      return _validateRows<M["DBRead"]>({ rows: raw, table: ctx.tableName })
        .length;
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
      const key = _assertUuid({
        value: id,
        label: ctx.primaryKey,
        table: ctx.tableName,
      });
      const patch = _stripUndefined({ row: data, table: ctx.tableName });
      if (Object.keys(patch).length === 0) {
        _fail({
          code: "invalid_input",
          message: "Update must specify at least one column.",
          table: ctx.tableName,
        });
      }
      const [row] = await _submitOperation<M["DBRead"]>({
        ctx,
        expectedCount: 1,
        operation: {
          operationId: crypto.randomUUID(),
          changes: [{ table: ctx.tableName, key, kind: "update", data: patch }],
        },
      });
      return row!;
    },
    delete: rejectHardDelete,
    bulkDelete: rejectHardDelete,
  };
}
