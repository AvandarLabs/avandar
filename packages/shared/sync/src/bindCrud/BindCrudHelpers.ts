import { isDefined, isNonNullish, makeObjectFromEntries } from "@avandar/utils";
import { SyncBindError } from "@sync/src/bindCrud/SyncBindError.ts";
import type {
  Operation,
  Read,
  SyncBindErrorCode,
  SyncBindErrorOptions,
  SyncBindingContext,
  SyncChange,
  SyncFilterOp,
  SyncOperationOutcome,
  SyncOperationState,
  SyncPendingOutcome,
  SyncRow,
  SyncWhereFilters,
} from "@sync/src/bindCrud/bindCrud.types.ts";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

function _isPlainObject(value: unknown): value is SyncRow {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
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
      value: value.filter(isNonNullish),
    };
  }
  if (operator === "is" && value === null) {
    return { type: "is_null" };
  }
  failSyncBind({
    code: "invalid_input",
    message: `Unsupported filter operator ${operator} on ${column}.`,
    table,
  });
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
  if (hostCode === "row_already_exists") {
    return { code: "row_already_exists", detail: "Record already exists" };
  }
  if (hostCode === "invalid_input" || hostCode === "invalid_request") {
    return { code: "invalid_input", detail: "Sync host rejected input" };
  }
  if (hostCode === "not_downloaded") {
    return { code: "not_downloaded", detail: "Rows are not downloaded yet" };
  }
  if (hostCode === "storage_full") {
    return { code: "storage_full", detail: "No disk space left" };
  }
  if (hostCode === "storage_damaged") {
    return { code: "storage_damaged", detail: "Stored data is damaged" };
  }
  if (hostCode === "transport_error") {
    return { code: "transport_error", detail: "Sync host transport failed" };
  }
  return {
    code: "host_protocol_error",
    detail: "Sync host returned an unexpected error",
  };
}

/** Maps a persisted queue state to its stable delivery outcome code. */
export function getSyncOperationOutcomeFromState(
  state: SyncOperationState,
): SyncOperationOutcome {
  return SYNC_OPERATION_OUTCOME_BY_STATE[state];
}

function _isSyncOperationState(value: unknown): value is SyncOperationState {
  return (
    typeof value === "string" &&
    Object.hasOwn(SYNC_OPERATION_OUTCOME_BY_STATE, value)
  );
}

/** Validates pending queue outcomes returned by the page status endpoint. */
export function getSyncPendingOutcomesFromStatusPayload(
  payload: unknown,
): SyncPendingOutcome[] {
  if (!_isPlainObject(payload) || !Array.isArray(payload.pendingOutcomes)) {
    failSyncBind({
      code: "host_protocol_error",
      message: "Sync host status did not return a pending outcome array.",
    });
  }
  return Array.from(payload.pendingOutcomes, (entry: unknown) => {
    const { operationId, state, outcome } = _isPlainObject(entry) ? entry : {};
    if (
      typeof operationId !== "string" ||
      !UUID_PATTERN.test(operationId) ||
      !_isSyncOperationState(state) ||
      outcome !== getSyncOperationOutcomeFromState(state)
    ) {
      failSyncBind({
        code: "host_protocol_error",
        message: "Sync host status returned an invalid pending outcome.",
      });
    }
    return {
      operationId: operationId.toLowerCase(),
      state,
      outcome: getSyncOperationOutcomeFromState(state),
    };
  });
}

/** Type guard identifying errors thrown by `bindCrud`. */
export function isSyncBindError(error: unknown): error is SyncBindError {
  return error instanceof SyncBindError;
}

/** Throws a structured `SyncBindError` for `bindCrud` call paths. */
export function failSyncBind(options: Readonly<SyncBindErrorOptions>): never {
  throw new SyncBindError(options);
}

function _assertSyncUuid(options: {
  value: unknown;
  label: string;
  table: string;
}): string {
  if (typeof options.value !== "string" || !UUID_PATTERN.test(options.value)) {
    failSyncBind({
      code: "invalid_input",
      message: `Invalid UUID for ${options.label}.`,
      table: options.table,
    });
  }
  return options.value.toLowerCase();
}

function _makeCleanSyncRowFromInput(options: {
  row: unknown;
  table: string;
}): SyncRow {
  if (!_isPlainObject(options.row)) {
    failSyncBind({
      code: "invalid_input",
      message: "Expected a plain row object.",
      table: options.table,
    });
  }
  return makeObjectFromEntries(
    Object.entries(options.row).filter(([, value]) => {
      return value !== undefined;
    }),
  );
}

function _makeSyncFiltersFromWhere<Row extends SyncRow>(options: {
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

function _validateSyncRows<DBRead extends SyncRow>(options: {
  rows: unknown;
  table: string;
  operationId?: string;
  expectedCount?: number;
}): DBRead[] {
  const { rows, table, operationId, expectedCount } = options;
  if (!Array.isArray(rows)) {
    failSyncBind({
      code: "host_protocol_error",
      message: `Sync host on ${table} did not return a row array.`,
      operationId,
      table,
    });
  }
  if (expectedCount !== undefined && rows.length !== expectedCount) {
    failSyncBind({
      code: "host_protocol_error",
      message: `Sync host on ${table} returned ${rows.length} rows, expected ${expectedCount}.`,
      operationId,
      table,
    });
  }
  return Array.from({ length: rows.length }, (_unused, index) => {
    if (!Object.hasOwn(rows, index)) {
      failSyncBind({
        code: "host_protocol_error",
        message: `Sync host on ${table} returned a sparse row array.`,
        operationId,
        table,
      });
    }
    const row: unknown = rows[index];
    if (!_isPlainObject(row)) {
      failSyncBind({
        code: "host_protocol_error",
        message: `Sync host on ${table} returned a non-object row.`,
        operationId,
        table,
      });
    }
    return row as DBRead;
  });
}

function _makeInsertChangeFromRow(options: {
  ctx: Readonly<SyncBindingContext>;
  row: unknown;
  recordId?: string;
}): { change: SyncChange; workspaceId: string | undefined } {
  const { ctx, row, recordId } = options;
  const clean = _makeCleanSyncRowFromInput({ row, table: ctx.tableName });
  const suppliedKey = recordId ?? clean[ctx.primaryKey];
  const key =
    suppliedKey === undefined
      ? crypto.randomUUID()
      : _assertSyncUuid({
          value: suppliedKey,
          label: ctx.primaryKey,
          table: ctx.tableName,
        });
  const data: SyncRow = { ...clean, [ctx.primaryKey]: key };
  const rawWs = data[ctx.workspaceColumn];
  const workspaceId =
    rawWs === undefined
      ? undefined
      : _assertSyncUuid({
          value: rawWs,
          label: ctx.workspaceColumn,
          table: ctx.tableName,
        });
  return {
    change: { table: ctx.tableName, key, kind: "insert", data },
    workspaceId,
  };
}

async function _sendHostRequest(
  options: Readonly<{
    ctx: Readonly<SyncBindingContext>;
    request: Readonly<Read | Operation>;
  }>,
): Promise<unknown> {
  const { ctx, request } = options;
  try {
    return await ctx.host.request(request);
  } catch (error) {
    if (isSyncBindError(error)) {
      throw error;
    }
    const classified = _classifyHostRequestError(error);
    failSyncBind({
      code: classified.code,
      message: `${classified.detail} on ${ctx.tableName}.`,
      operationId: "operationId" in request ? request.operationId : undefined,
      table: ctx.tableName,
      cause: error,
    });
  }
}

async function _submitSyncOperation<DBRead extends SyncRow>(options: {
  ctx: Readonly<SyncBindingContext>;
  operation: Operation;
  expectedCount: number;
}): Promise<DBRead[]> {
  const { ctx, operation, expectedCount } = options;
  const raw = await _sendHostRequest({ ctx, request: operation });
  const receipt = _isPlainObject(raw) ? raw : {};
  // Only a repeated operation can be refused already. Every other state means
  // that the edit is saved, also when it waits for another one.
  if (receipt.state === "refused") {
    failSyncBind({
      code: "operation_refused",
      message: `The server refused this operation on ${ctx.tableName}.`,
      operationId: operation.operationId,
      table: ctx.tableName,
    });
  }
  return _validateSyncRows<DBRead>({
    rows: receipt.rows,
    table: ctx.tableName,
    operationId: operation.operationId,
    expectedCount,
  });
}

function _getSharedWorkspaceIdFromRows(options: {
  ctx: Readonly<SyncBindingContext>;
  workspaceIds: ReadonlyArray<string | undefined>;
}): string | undefined {
  const wsIds = new Set(options.workspaceIds.filter(isDefined));
  if (wsIds.size > 1) {
    failSyncBind({
      code: "invalid_input",
      message: "All rows in bulkInsert must target the same workspace.",
      table: options.ctx.tableName,
    });
  }
  const [workspaceId] = [...wsIds];
  return workspaceId;
}

/**
 * Translates CRUD requests and validates the replies from the local sync host.
 */
export const BindCrudHelpers = {
  /** Validates and lowercases a UUID field value for `bindCrud` operations. */
  assertSyncUuid: _assertSyncUuid,

  /** Strips `undefined` entries from an input row for `bindCrud` writes. */
  makeCleanSyncRowFromInput: _makeCleanSyncRowFromInput,

  /**
   * Builds an insert `SyncChange` and optional workspace id from a row. The
   * record gets `recordId`, else the row's own ID, else a random one.
   */
  makeInsertChangeFromRow: _makeInsertChangeFromRow,

  /** Converts CRUD `where` filter clauses into `SyncHost` read filters. */
  makeSyncFiltersFromWhere: _makeSyncFiltersFromWhere,

  /** Returns the shared workspace ID, or undefined when no row supplies one. */
  getSharedWorkspaceIdFromRows: _getSharedWorkspaceIdFromRows,

  /** Sends a request to a `SyncHost` and gives its failure a stable code. */
  sendHostRequest: _sendHostRequest,

  /**
   * Submits a write `Operation` to a `SyncHost` and validates reply rows.
   * Fails with `operation_refused` if the server refused it earlier.
   */
  submitSyncOperation: _submitSyncOperation,

  /** Validates that a `SyncHost` reply holds plain row objects. */
  validateSyncRows: _validateSyncRows,
};
