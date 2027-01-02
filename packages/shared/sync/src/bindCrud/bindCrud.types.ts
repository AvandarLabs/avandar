import type { Intention } from "@avandar/utils";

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

/** The values that the person saw in a row before they changed it. */
type SyncSeenValues = {
  /**
   * The seen value of each column that an update changes, or of every column
   * for a delete and for `onlyIfUnchanged`.
   */
  from: SyncRow;
  /** Whether to refuse the change if a value in `from` is different now. */
  onlyIfUnchanged?: true;
};

/** Single row change within a sync `Operation`. */
export type SyncChange = { table: string; key: string } & (
  | { kind: "insert"; data: SyncRow; from?: undefined }
  | ({ kind: "update"; data: SyncRow } & SyncSeenValues)
  | ({ kind: "delete"; data?: undefined } & SyncSeenValues)
);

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

/** Stable error codes thrown by `bindCrud` so callers never parse messages. */
export type SyncBindErrorCode =
  | "local_commit_failed"
  | "row_already_exists"
  | "operation_refused"
  | "invalid_input"
  | "unsupported_operation"
  | "not_downloaded"
  | "storage_full"
  | "storage_damaged"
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

/** Content-free pending operation outcome exposed across restarts. */
export type SyncPendingOutcome = {
  operationId: string;
  state: SyncOperationState;
  outcome: SyncOperationOutcome;
};

/** Reads pending operation outcomes without changing the CRUD contract. */
export type SyncPendingOutcomeReader = () => Promise<
  readonly SyncPendingOutcome[]
>;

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

/** What `SyncCrudFunctions.insert` takes. */
type SyncInsertParams<M extends SyncCrudSpecTypes> = {
  data: M["DBInsert"];
  upsert?: boolean;
  onConflict?: { columnNames: string[]; ignoreDuplicates: boolean };
  /**
   * The IDs of the operation and the record. Without it the operation ID is
   * random, and the record keeps the row's own ID or gets a random one.
   */
  intention?: Intention;
  logger?: unknown;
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
  }) => Promise<number>;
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
  insert: (params: SyncInsertParams<M>) => Promise<M["DBRead"]>;
  bulkInsert: (params: {
    data: ReadonlyArray<M["DBInsert"]>;
    upsert?: boolean;
    onConflict?: { columnNames: string[]; ignoreDuplicates: boolean };
    logger?: unknown;
  }) => Promise<Array<M["DBRead"]>>;
  update: (params: {
    /** The whole row as the person saw it. */
    from: M["DBRead"];
    data: M["DBUpdate"];
    onlyIfUnchanged?: boolean;
    logger?: unknown;
  }) => Promise<M["DBRead"]>;
  delete: (params: {
    /** The whole row as the person saw it. */
    from: M["DBRead"];
    onlyIfUnchanged?: boolean;
    logger?: unknown;
  }) => Promise<void>;
  bulkDelete: (params: {
    /** The whole rows as the person saw them. */
    from: ReadonlyArray<M["DBRead"]>;
    logger?: unknown;
  }) => Promise<void>;
};

/** Internal binding state shared between `bindCrud` and `bindCrudHelpers`. */
export type SyncBindingContext = {
  tableName: string;
  primaryKey: string;
  workspaceColumn: string;
  host: SyncHost;
};
