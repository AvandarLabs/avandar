/**
 * In-memory `SyncHost` test harness shared by `bindCrud` unit tests and
 * `createRdbCrudClient` sync integration tests.
 */
import { propEq } from "@avandar/utils";
// oxlint-disable-next-line no-restricted-imports -- Sync package has no alias.
import {
  getSyncOperationOutcomeFromState,
  type Operation,
  type Read,
  type SyncChange,
  type SyncHost,
  type SyncOperationState,
  type SyncPendingOutcome,
  type SyncReceipt,
  type SyncRow,
} from "../bindCrud.ts";
// oxlint-disable-next-line no-restricted-imports -- Sync package has no alias.
import {
  TEST_AUTHOR_ID,
  TEST_BASE_TIMESTAMP,
  TEST_COMMENT_ID,
  TEST_INDIVIDUAL_ID,
  TEST_WORKSPACE_ID,
  type WireNullVsMissingInsert,
  type WireRichTextNode,
  type WireScalars,
  type WireStructuredDocument,
  type WireValues,
  type WireValuesFixture,
} from "./BindCrudWireFixture.ts";

export {
  TEST_AUTHOR_ID,
  TEST_BASE_TIMESTAMP,
  TEST_COMMENT_ID,
  TEST_INDIVIDUAL_ID,
  TEST_WORKSPACE_ID,
};
export type {
  WireNullVsMissingInsert,
  WireRichTextNode,
  WireScalars,
  WireStructuredDocument,
  WireValues,
  WireValuesFixture,
};

type PersistedQueueEntry = {
  operationId: string;
  state: SyncOperationState;
  requestBytes: string;
};

type PersistedHostState = {
  tables: Map<string, Map<string, SyncRow>>;
  queue: PersistedQueueEntry[];
  seq: number;
};

/** In-memory `SyncHost` test harness supporting failure and restart checks. */
export type FakeHostHarness = {
  host: SyncHost;
  requests: Array<Read | Operation>;
  setFailNextCommit: (shouldFail: boolean) => void;
  setNextOperationError: (error: Error | undefined) => void;
  markDispatchUnconfirmed: () => string;
  getPendingOutcomes: () => SyncPendingOutcome[];
  replayNextPendingBytes: () => string;
  restart: () => FakeHostHarness;
  emitChange: (seq: number, tables: string[]) => void;
};

type FakeHostControls = Pick<
  FakeHostHarness,
  "markDispatchUnconfirmed" | "getPendingOutcomes" | "replayNextPendingBytes"
>;

type FakeHostConnection = Pick<
  FakeHostHarness,
  "requests" | "setFailNextCommit" | "setNextOperationError"
> & { request: SyncHost["request"] };

function _matchesReadFilter(options: {
  row: SyncRow;
  filter: NonNullable<Read["filters"]>[number];
}): boolean {
  const { row, filter } = options;
  const actual = row[filter.column];
  switch (filter.op.type) {
    case "eq":
      return actual === filter.op.value;
    case "neq":
      return actual !== filter.op.value;
    case "in":
      return filter.op.value.includes(actual);
    case "is_null":
      return actual === null || actual === undefined;
    case "is_not_null":
      return actual !== null && actual !== undefined;
    case "lt":
    case "lte":
    case "gt":
    case "gte":
      return false;
  }
  void (filter.op satisfies never);
  return false;
}

function _getOrCreateTable(options: {
  tables: Map<string, Map<string, SyncRow>>;
  name: string;
}): Map<string, SyncRow> {
  const { tables, name } = options;
  const existing = tables.get(name);
  if (existing) {
    return existing;
  }
  const created = new Map<string, SyncRow>();
  tables.set(name, created);
  return created;
}

function _applyInMemoryChange(options: {
  state: PersistedHostState;
  change: SyncChange;
}): SyncRow {
  const { state, change } = options;
  const table = _getOrCreateTable({
    tables: state.tables,
    name: change.table,
  });
  const kind: "insert" | "update" = change.kind;
  if (kind === "insert") {
    const stored: SyncRow = {
      author_user_id: TEST_AUTHOR_ID,
      created_at: TEST_BASE_TIMESTAMP,
      updated_at: TEST_BASE_TIMESTAMP,
      edited_at: null,
      deleted_at: null,
      ...change.data,
      id: change.key,
      workspace_id: change.data.workspace_id ?? TEST_WORKSPACE_ID,
    };
    table.set(change.key, stored);
    return { ...stored };
  }
  const existing = table.get(change.key);
  if (!existing) {
    throw new Error(`Row not found: ${change.table}(${change.key})`);
  }
  const updated: SyncRow = {
    ...existing,
    ...change.data,
    updated_at: TEST_BASE_TIMESTAMP,
  };
  table.set(change.key, updated);
  return { ...updated };
}

function _applyInMemoryOperation(options: {
  state: PersistedHostState;
  op: Operation;
}): SyncReceipt {
  const { state, op } = options;
  const rows = op.changes.map((change) => {
    return _applyInMemoryChange({ state, change });
  });
  state.seq += 1;
  state.queue.push({
    operationId: op.operationId,
    state: "waiting",
    requestBytes: JSON.stringify(op),
  });
  return {
    operationId: op.operationId,
    seq: state.seq,
    state: "waiting",
    changeSeq: state.seq,
    rows,
  };
}

function _executeInMemoryRead(options: {
  state: PersistedHostState;
  query: Read;
}): SyncRow[] {
  const { state, query } = options;
  const allRows = [
    ..._getOrCreateTable({
      tables: state.tables,
      name: query.table,
    }).values(),
  ];
  const filtered = allRows.filter((row) => {
    return (query.filters ?? []).every((filter) => {
      return _matchesReadFilter({ row, filter });
    });
  });
  const sorted = [...filtered].sort((left, right) => {
    return (query.orderBy ?? []).reduce((order, clause) => {
      if (order !== 0) {
        return order;
      }
      const cmp = String(left[clause.column] ?? "").localeCompare(
        String(right[clause.column] ?? ""),
      );
      return clause.direction === "desc" ? -cmp : cmp;
    }, 0);
  });
  const start = query.offset ?? 0;
  const end = query.limit === undefined ? undefined : start + query.limit;
  return sorted.slice(start, end).map((row) => {
    return { ...row };
  });
}

function _clonePersistedState(state: PersistedHostState): PersistedHostState {
  const clonedTables = new Map<string, Map<string, SyncRow>>();
  state.tables.forEach((rows, tableName) => {
    const tableCopy = new Map<string, SyncRow>();
    rows.forEach((row, key) => {
      tableCopy.set(key, structuredClone(row));
    });
    clonedTables.set(tableName, tableCopy);
  });
  return {
    tables: clonedTables,
    queue: state.queue.map((entry) => {
      return { ...entry };
    }),
    seq: state.seq,
  };
}

function _createFakeQueueControls(state: PersistedHostState): FakeHostControls {
  return {
    markDispatchUnconfirmed: () => {
      const nextEntry = state.queue.find((entry) => {
        return entry.state === "sending" || entry.state === "waiting";
      });
      if (!nextEntry) {
        throw new Error("No queued operation to dispatch.");
      }
      nextEntry.state = "sending";
      return nextEntry.requestBytes;
    },
    getPendingOutcomes: () => {
      return state.queue.map((entry) => {
        return {
          operationId: entry.operationId,
          state: entry.state,
          outcome: getSyncOperationOutcomeFromState(entry.state),
        };
      });
    },
    replayNextPendingBytes: () => {
      const nextEntry =
        state.queue.find(propEq("state", "sending")) ??
        state.queue.find(propEq("state", "waiting"));
      if (!nextEntry) {
        throw new Error("No pending operation to replay.");
      }
      return nextEntry.requestBytes;
    },
  };
}

function _createFakeHostConnection(
  state: PersistedHostState,
): FakeHostConnection {
  const requests: Array<Read | Operation> = [];
  let failNextCommit = false;
  let nextOperationError: Error | undefined;
  return {
    requests,
    setFailNextCommit: (shouldFail) => {
      failNextCommit = shouldFail;
    },
    setNextOperationError: (error) => {
      nextOperationError = error;
    },
    request: async (op) => {
      requests.push(op);
      if (_isSyncOperation(op)) {
        if (nextOperationError !== undefined) {
          const toThrow = nextOperationError;
          nextOperationError = undefined;
          throw toThrow;
        }
        if (failNextCommit) {
          failNextCommit = false;
          throw Object.assign(new Error("sqlite disk full"), {
            code: "local_commit_failed",
            status: 422,
            operationId: op.operationId,
          });
        }
        return _applyInMemoryOperation({ state, op });
      }
      return _executeInMemoryRead({ state, query: op });
    },
  };
}

function _createHarnessFromState(
  initialState?: PersistedHostState,
): FakeHostHarness {
  const state: PersistedHostState = initialState
    ? _clonePersistedState(initialState)
    : { tables: new Map(), queue: [], seq: 0 };
  const listeners = new Set<(seq: number, tables: string[]) => void>();
  const { request, ...connection } = _createFakeHostConnection(state);

  return {
    ...connection,
    ..._createFakeQueueControls(state),
    restart: () => {
      return _createHarnessFromState(state);
    },
    emitChange: (changeSeq, changedTables) => {
      listeners.forEach((listener) => {
        listener(changeSeq, changedTables);
      });
    },
    host: {
      request,
      observe: (listener) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
    },
  };
}

function _isSyncOperation(input: Read | Operation): input is Operation {
  return "changes" in input;
}

function _createInMemorySyncHost(): FakeHostHarness {
  return _createHarnessFromState();
}

/** Creates and inspects an in-memory host for binding and client tests. */
export const BindCrudTestHarness = {
  /** Type guard distinguishing a write `Operation` from a `Read` request. */
  isSyncOperation: _isSyncOperation,

  /**
   * Creates an isolated in-memory `SyncHost` harness for CRUD binding tests.
   */
  createInMemorySyncHost: _createInMemorySyncHost,
};
