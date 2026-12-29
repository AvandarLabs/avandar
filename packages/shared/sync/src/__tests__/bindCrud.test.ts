/**
 * Verifies `bindCrud` CRUD operations, `wire.json` value parity with
 * `CommentParsers`, typed failure outcomes (`local_commit_failed` vs
 * `unconfirmed_send` through restart), invalid input rejection, and test-only
 * injection into `createRdbCrudClient`.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createModelCrudClient } from "@avandar/clients";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CommentParsers } from "$/models/comments/Comment/Comment.ts";
import { CommentReactionParsers } from "$/models/comments/CommentReaction/CommentReaction.ts";
import {
  createRdbCrudClient,
  SYNC_TEST_HOST_GLOBAL_KEY,
} from "$/RdbCrudClient/createRdbCrudClient.ts";
import {
  bindCrud,
  getSyncOperationOutcomeFromState,
  isSyncBindError,
  SyncBindError,
} from "../bindCrud.ts";
import type { Comment } from "$/models/comments/Comment/Comment.ts";
import type { CommentReaction } from "$/models/comments/CommentReaction/CommentReaction.ts";
import type { Individual } from "$/models/ontology/Individual/Individual.ts";
import type { RichTextDocument } from "$/models/RichTextDocument/RichTextDocument.ts";
import type { User } from "$/models/User/User.ts";
import type { Workspace } from "$/models/Workspace/Workspace.ts";
import type { SyncTestHostRegistry } from "$/RdbCrudClient/createRdbCrudClient.ts";
import type {
  Operation,
  Read,
  SyncHost,
  SyncOperationState,
  SyncPendingOutcome,
  SyncRow,
} from "../bindCrud.ts";

const { restFrom } = vi.hoisted(() => {
  return { restFrom: vi.fn() };
});

vi.mock("$/db/supabase/AvaSupabase.ts", () => {
  return {
    AvaSupabase: {
      db: () => {
        return { from: restFrom };
      },
    },
  };
});

type WireValuesFixture = {
  values: {
    structuredDocument: RichTextDocument.T;
    nullVsMissing: {
      insertWithExplicitNull: {
        id: string;
        workspace_id: string;
        parent_id: string;
        author_id: string;
        body: RichTextDocument.T;
        body_text: string;
        body_schema_version: number;
        deleted_at: null;
      };
      updateOmittingNullable: { body_text: string };
      updateSettingExplicitNull: {
        body: null;
        body_text: null;
        deleted_at: string;
      };
    };
    uuids: { valid: string[]; invalid: string[] };
    timestamps: { valid: string[]; invalid: string[] };
    scalars: {
      emptyText: string;
      unicodeText: string;
      zeroInteger: number;
      positiveInteger: number;
      negativeInteger: number;
      trueBool: boolean;
      falseBool: boolean;
    };
  };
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

type CommentCrudTypes = {
  modelName: "Comment";
  tableName: "comments";
  dbTablePrimaryKey: "id";
  modelPrimaryKeyType: Comment.Id;
  DBRead: Comment.T<"DBRead">;
  DBInsert: Comment.T<"DBInsert">;
  DBUpdate: Comment.T<"DBUpdate">;
  Read: Comment.T<"Read">;
  Insert: Comment.T<"Insert">;
  Update: Comment.T<"Update">;
};

type FakeHostHarness = {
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

const WORKSPACE_ID = "22222222-2222-4222-8222-222222222222" as Workspace.Id;
const INDIVIDUAL_ID = "44444444-4444-4444-8444-444444444444" as Individual.Id;
const AUTHOR_ID = "11111111-1111-4111-8111-111111111111" as User.Id;
const COMMENT_ID = "33333333-3333-4333-8333-333333333331" as Comment.Id;
const REACTION_ID = "55555555-5555-4555-8555-555555555551" as CommentReaction.Id;
const BASE_TIMESTAMP = "2026-12-29T12:00:00.000000+00:00";

function _loadWireFixture(): WireValuesFixture {
  const fixturePath = resolve(
    fileURLToPath(new URL(".", import.meta.url)),
    "../../fixtures/wire.json",
  );
  return JSON.parse(readFileSync(fixturePath, "utf8")) as WireValuesFixture;
}

function _isOperation(input: Read | Operation): input is Operation {
  return "changes" in input;
}

function _matchesReadFilter(options: {
  row: SyncRow;
  filter: NonNullable<Read["filters"]>[number];
}): boolean {
  const { row, filter } = options;
  const actual = row[filter.column];
  if (filter.op.type === "eq") {
    return actual === filter.op.value;
  }
  if (filter.op.type === "neq") {
    return actual !== filter.op.value;
  }
  if (filter.op.type === "in") {
    return filter.op.value.includes(actual);
  }
  if (filter.op.type === "is_null") {
    return actual === null || actual === undefined;
  }
  if (filter.op.type === "is_not_null") {
    return actual !== null && actual !== undefined;
  }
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

function _applyInMemoryOperation(options: {
  state: PersistedHostState;
  op: Operation;
}): {
  operationId: string;
  seq: number;
  state: SyncOperationState;
  changeSeq: number;
  rows: SyncRow[];
} {
  const { state, op } = options;
  const rows = op.changes.map((change) => {
    const table = _getOrCreateTable({
      tables: state.tables,
      name: change.table,
    });
    if (change.kind === "insert") {
      const stored: SyncRow = {
        author_user_id: AUTHOR_ID,
        created_at: BASE_TIMESTAMP,
        updated_at: BASE_TIMESTAMP,
        edited_at: null,
        deleted_at: null,
        ...change.data,
        id: change.key,
        workspace_id: change.data.workspace_id ?? WORKSPACE_ID,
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
      updated_at: BASE_TIMESTAMP,
    };
    table.set(change.key, updated);
    return { ...updated };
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

function _createInMemorySyncHost(
  initialState?: PersistedHostState,
): FakeHostHarness {
  const state: PersistedHostState = initialState
    ? _clonePersistedState(initialState)
    : { tables: new Map(), queue: [], seq: 0 };
  const requests: Array<Read | Operation> = [];
  const listeners = new Set<(seq: number, tables: string[]) => void>();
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
    markDispatchUnconfirmed: () => {
      const next = state.queue.find((entry) => {
        return entry.state === "sending" || entry.state === "waiting";
      });
      if (!next) {
        throw new Error("No queued operation to dispatch.");
      }
      next.state = "sending";
      return next.requestBytes;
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
      const next =
        state.queue.find((entry) => {
          return entry.state === "sending";
        }) ??
        state.queue.find((entry) => {
          return entry.state === "waiting";
        });
      if (!next) {
        throw new Error("No pending operation to replay.");
      }
      return next.requestBytes;
    },
    restart: () => {
      return _createInMemorySyncHost(state);
    },
    emitChange: (changeSeq, changedTables) => {
      listeners.forEach((listener) => {
        listener(changeSeq, changedTables);
      });
    },
    host: {
      request: async (op) => {
        requests.push(op);
        if (_isOperation(op)) {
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
      observe: (listener) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
    },
  };
}

function _buildDbCommentRow(
  overrides: Partial<Comment.T<"DBRead">> = {},
): Comment.T<"DBRead"> {
  return {
    id: COMMENT_ID,
    workspace_id: WORKSPACE_ID,
    individual_id: INDIVIDUAL_ID,
    author_user_id: AUTHOR_ID,
    body: {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "ok" }] }],
    },
    body_text: "ok",
    body_schema_version: 1,
    created_at: BASE_TIMESTAMP,
    updated_at: BASE_TIMESTAMP,
    edited_at: null,
    deleted_at: null,
    ...overrides,
  };
}

function _setGlobalTestHost(
  registry: SyncTestHostRegistry | undefined,
): void {
  const target = globalThis as Partial<
    Record<typeof SYNC_TEST_HOST_GLOBAL_KEY, SyncTestHostRegistry>
  >;
  if (registry === undefined) {
    delete target[SYNC_TEST_HOST_GLOBAL_KEY];
    return;
  }
  target[SYNC_TEST_HOST_GLOBAL_KEY] = registry;
}

function _mockRestGetById(row: unknown): void {
  restFrom.mockImplementation(() => {
    return {
      select: () => {
        return {
          eq: () => {
            return {
              maybeSingle: () => {
                return {
                  throwOnError: () => {
                    return Promise.resolve({ data: row });
                  },
                };
              },
            };
          },
        };
      },
    };
  });
}

function _bindCommentCrud(host: SyncHost) {
  return bindCrud<CommentCrudTypes>(
    {
      modelName: "Comment",
      tableName: "comments",
      dbTablePrimaryKey: "id",
      parsers: CommentParsers,
    },
    host,
  );
}

afterEach(() => {
  _setGlobalTestHost(undefined);
  restFrom.mockReset();
});

describe("bindCrud", () => {
  it("routes unchanged Comment insert, update, getById, getPage, and getCount through SyncHost", async () => {
    const harness = _createInMemorySyncHost();
    const crudFunctions = _bindCommentCrud(harness.host);
    const client = createModelCrudClient({
      modelName: "Comment",
      parsers: CommentParsers,
      crudFunctions,
    });
    const doc = _loadWireFixture().values.structuredDocument;

    const inserted = await client.insert({
      data: {
        workspaceId: WORKSPACE_ID,
        individualId: INDIVIDUAL_ID,
        body: doc,
        bodyText: "initial text",
        bodySchemaVersion: 1,
      },
    });

    expect(inserted.id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(inserted.body).toEqual(doc);
    expect(inserted.bodyText).toBe("initial text");

    const updated = await client.update({
      id: inserted.id,
      data: { bodyText: "edited text" },
    });
    expect(updated.bodyText).toBe("edited text");
    expect(updated.body).toEqual(doc);

    const fetched = await client.getById({ id: inserted.id });
    expect(fetched?.bodyText).toBe("edited text");
    expect(await client.getById({ id: undefined })).toBeUndefined();

    const count = await client.getCount({
      where: { individual_id: { eq: INDIVIDUAL_ID }, deleted_at: { is: null } },
    });
    expect(count).toBe(1);

    const page = await client.getPage({
      where: { id: { in: [inserted.id] } },
      orderBy: [{ column: "created_at", direction: "asc" }],
      pageSize: 10,
      pageNum: 0,
    });
    expect(page.rows).toHaveLength(1);
    expect(page.rows[0]?.id).toBe(inserted.id);

    const bulkRows = await client.bulkInsert({
      data: [
        {
          workspaceId: WORKSPACE_ID,
          individualId: INDIVIDUAL_ID,
          body: doc,
          bodyText: "bulk one",
          bodySchemaVersion: 1,
        },
        {
          workspaceId: WORKSPACE_ID,
          individualId: INDIVIDUAL_ID,
          body: doc,
          bodyText: "bulk two",
          bodySchemaVersion: 1,
        },
      ],
    });
    expect(bulkRows).toHaveLength(2);
    expect(await client.bulkInsert({ data: [] })).toEqual([]);
  });

  it("distinguishes failed local commit from unconfirmed send through restart", async () => {
    const harness = _createInMemorySyncHost();
    const doc = _loadWireFixture().values.structuredDocument;
    const makeClient = (host: SyncHost) => {
      return createModelCrudClient({
        modelName: "Comment",
        parsers: CommentParsers,
        crudFunctions: _bindCommentCrud(host),
      });
    };

    const client = makeClient(harness.host);

    // 1. Failed local commit raises typed SyncBindError("local_commit_failed")
    // and leaves nothing saved locally, even after restart.
    harness.setFailNextCommit(true);
    let caughtError: unknown;
    try {
      await client.insert({
        data: {
          workspaceId: WORKSPACE_ID,
          individualId: INDIVIDUAL_ID,
          body: doc,
          bodyText: "must not save",
          bodySchemaVersion: 1,
        },
      });
    } catch (error) {
      caughtError = error;
    }

    expect(isSyncBindError(caughtError)).toBe(true);
    expect(caughtError).toBeInstanceOf(SyncBindError);
    if (isSyncBindError(caughtError)) {
      expect(caughtError.code).toBe("local_commit_failed");
      expect(caughtError.operationId).toMatch(/^[0-9a-f-]{36}$/i);
      expect(caughtError.table).toBe("comments");
    }

    const afterFailedRestart = harness.restart();
    expect(afterFailedRestart.getPendingOutcomes()).toEqual([]);
    expect(await makeClient(afterFailedRestart.host).getCount({})).toBe(0);

    // 2. Unconfirmed send stays persisted with stable typed outcome
    // "unconfirmed_send" through restart and replays exact operationId + bytes.
    const saved = await client.insert({
      data: {
        workspaceId: WORKSPACE_ID,
        individualId: INDIVIDUAL_ID,
        body: doc,
        bodyText: "waiting on server reply",
        bodySchemaVersion: 1,
      },
    });
    const firstDispatchBytes = harness.markDispatchUnconfirmed();
    const firstOp = JSON.parse(firstDispatchBytes) as Operation;

    const restarted = harness.restart();
    const outcomesAfterRestart = restarted.getPendingOutcomes();
    expect(outcomesAfterRestart).toEqual([
      {
        operationId: firstOp.operationId,
        state: "sending",
        outcome: "unconfirmed_send",
      },
    ]);

    const restartedRow = await makeClient(restarted.host).getById({
      id: saved.id,
    });
    expect(restartedRow?.bodyText).toBe("waiting on server reply");

    const retryBytes = restarted.replayNextPendingBytes();
    expect(retryBytes).toBe(firstDispatchBytes);
    expect((JSON.parse(retryBytes) as Operation).operationId).toBe(
      firstOp.operationId,
    );
  });

  it("classifies structured host error codes without parsing error messages", async () => {
    const harness = _createInMemorySyncHost();
    const crudFns = _bindCommentCrud(harness.host);
    const sampleInsert = {
      workspace_id: WORKSPACE_ID,
      individual_id: INDIVIDUAL_ID,
      body: { type: "doc", content: [] },
      body_text: "probe",
      body_schema_version: 1,
    };

    harness.setNextOperationError(
      Object.assign(new Error("local_commit_failed text inside transport"), {
        code: "transport_error",
      }),
    );
    await expect(crudFns.insert({ data: sampleInsert })).rejects.toMatchObject({
      code: "transport_error",
      table: "comments",
    });

    harness.setNextOperationError(
      Object.assign(new Error("bad schema"), {
        code: "invalid_request",
        status: 400,
      }),
    );
    await expect(crudFns.insert({ data: sampleInsert })).rejects.toMatchObject({
      code: "invalid_input",
      table: "comments",
    });

    harness.setNextOperationError(
      Object.assign(new Error("unauthorized token"), {
        code: "unauthorized",
        status: 401,
      }),
    );
    await expect(crudFns.insert({ data: sampleInsert })).rejects.toMatchObject({
      code: "host_protocol_error",
      table: "comments",
    });

    harness.setNextOperationError(
      new Error("local_commit_failed without code"),
    );
    await expect(crudFns.insert({ data: sampleInsert })).rejects.toMatchObject({
      code: "host_protocol_error",
      table: "comments",
    });

    harness.setNextOperationError(
      Object.assign(new Error("generic failure"), {
        code: "local_commit_failed",
        status: 422,
      }),
    );
    await expect(crudFns.insert({ data: sampleInsert })).rejects.toMatchObject({
      code: "local_commit_failed",
      table: "comments",
    });
  });

  it("handles undefined filters, null/undefined items inside in, and SQL = NULL semantics for eq: null", async () => {
    const harness = _createInMemorySyncHost();
    const crudFns = _bindCommentCrud(harness.host);
    const inserted = await crudFns.insert({
      data: {
        id: COMMENT_ID,
        workspace_id: WORKSPACE_ID,
        individual_id: INDIVIDUAL_ID,
        body: { type: "doc", content: [] },
        body_text: "filter test",
        body_schema_version: 1,
        deleted_at: null,
      },
    });

    // Undefined values across eq, in, and is are omitted instead of throwing.
    const countWithUndefined = await crudFns.getCount({
      where: {
        id: { eq: undefined, in: undefined },
        deleted_at: { is: undefined },
      },
    });
    expect(countWithUndefined).toBe(1);
    const undefinedRead = harness.requests.at(-1) as Read;
    expect(undefinedRead.filters).toBeUndefined();

    // `in` strips null and undefined values; matching non-null values still match.
    const pageWithMixedIn = await crudFns.getPage({
      where: {
        body_text: {
          in: [undefined, null, "filter test"],
        },
      },
      pageSize: 10,
      pageNum: 0,
    });
    expect(pageWithMixedIn).toHaveLength(1);
    expect(pageWithMixedIn[0]?.id).toBe(inserted.id);
    const mixedInRead = harness.requests.at(-1) as Read;
    expect(mixedInRead.filters).toEqual([
      { column: "body_text", op: { type: "in", value: ["filter test"] } },
    ]);

    // `in` with only null/undefined becomes empty `in: []` and matches 0 rows.
    const emptyInCount = await crudFns.getCount({
      where: {
        deleted_at: { in: [null, undefined] },
      },
    });
    expect(emptyInCount).toBe(0);
    const emptyInRead = harness.requests.at(-1) as Read;
    expect(emptyInRead.filters).toEqual([
      { column: "deleted_at", op: { type: "in", value: [] } },
    ]);

    // `eq: null` emits `{ type: "in", value: [] }` (0 rows, SQL `= NULL` semantics).
    const eqNullCount = await crudFns.getCount({
      where: { deleted_at: { eq: null } },
    });
    expect(eqNullCount).toBe(0);
    const eqNullRead = harness.requests.at(-1) as Read;
    expect(eqNullRead.filters).toEqual([
      { column: "deleted_at", op: { type: "in", value: [] } },
    ]);
  });

  it("round-trips wire.json structured document, null vs missing, UUIDs, timestamps, and scalars through CommentParsers", async () => {
    const fixture = _loadWireFixture().values;
    const harness = _createInMemorySyncHost();
    const client = createModelCrudClient({
      modelName: "Comment",
      parsers: CommentParsers,
      crudFunctions: _bindCommentCrud(harness.host),
    });

    const created = await client.insert({
      data: {
        id: fixture.nullVsMissing.insertWithExplicitNull.id as Comment.Id,
        workspaceId: WORKSPACE_ID,
        individualId: INDIVIDUAL_ID,
        body: fixture.structuredDocument,
        bodyText: fixture.scalars.unicodeText,
        bodySchemaVersion: fixture.scalars.positiveInteger,
        deletedAt: undefined,
      },
    });
    expect(created.body).toEqual(fixture.structuredDocument);
    expect(created.bodyText).toBe(fixture.scalars.unicodeText);
    expect(created.bodySchemaVersion).toBe(fixture.scalars.positiveInteger);
    expect(created.deletedAt).toBeUndefined();

    const insertOp = harness.requests[0];
    expect(
      insertOp && _isOperation(insertOp)
        ? insertOp.changes[0]?.data.deleted_at
        : "wrong",
    ).toBeNull();

    const textOnlyPatch = CommentParsers.fromModelUpdateToDBUpdate({
      bodyText: fixture.nullVsMissing.updateOmittingNullable.body_text,
    });
    expect(textOnlyPatch).toEqual({
      body_text: fixture.nullVsMissing.updateOmittingNullable.body_text,
    });
    expect("body" in textOnlyPatch).toBe(false);
    expect("deleted_at" in textOnlyPatch).toBe(false);

    const crudFns = _bindCommentCrud(harness.host);
    const softDeletedRow = await crudFns.update({
      id: created.id,
      data: fixture.nullVsMissing.updateSettingExplicitNull,
    });
    const parsedSoftDeleted =
      CommentParsers.fromDBReadToModelRead(softDeletedRow);
    expect(parsedSoftDeleted.body).toBeUndefined();
    expect(parsedSoftDeleted.bodyText).toBeUndefined();
    expect(parsedSoftDeleted.deletedAt).toBe(
      fixture.nullVsMissing.updateSettingExplicitNull.deleted_at,
    );

    fixture.uuids.valid.forEach((uuid) => {
      const parsed = CommentParsers.fromDBReadToModelRead(
        _buildDbCommentRow({ id: uuid }),
      );
      expect(parsed.id).toBe(uuid);
    });
    fixture.timestamps.valid.forEach((ts) => {
      const parsed = CommentParsers.fromDBReadToModelRead(
        _buildDbCommentRow({ created_at: ts, updated_at: ts }),
      );
      expect(parsed.createdAt).toBe(ts);
    });

    const emptyTextRow = CommentParsers.fromDBReadToModelRead(
      _buildDbCommentRow({
        body_text: fixture.scalars.emptyText,
        body_schema_version: fixture.scalars.zeroInteger,
      }),
    );
    expect(emptyTextRow.bodyText).toBe("");
    expect(emptyTextRow.bodySchemaVersion).toBe(0);
  });

  it("rejects invalid UUIDs, invalid timestamps, empty updates, upsert, and hard deletes with typed codes", async () => {
    const fixture = _loadWireFixture().values;
    const harness = _createInMemorySyncHost();
    const crudFns = _bindCommentCrud(harness.host);

    fixture.uuids.invalid.forEach((badUuid) => {
      expect(() => {
        CommentParsers.fromDBReadToModelRead(
          _buildDbCommentRow({ id: badUuid }),
        );
      }).toThrow();
    });

    fixture.timestamps.invalid.forEach((badTimestamp) => {
      expect(() => {
        CommentParsers.fromDBReadToModelRead(
          _buildDbCommentRow({ created_at: badTimestamp }),
        );
      }).toThrow();
    });

    await expect(
      crudFns.insert({
        data: {
          id: "not-a-uuid",
          workspace_id: WORKSPACE_ID,
          individual_id: INDIVIDUAL_ID,
          body: { type: "doc", content: [] },
          body_text: "x",
          body_schema_version: 1,
        },
      }),
    ).rejects.toMatchObject({ code: "invalid_input" });

    await expect(
      crudFns.update({ id: COMMENT_ID, data: {} }),
    ).rejects.toMatchObject({ code: "invalid_input" });

    await expect(
      crudFns.getPage({ pageSize: -1, pageNum: 0 }),
    ).rejects.toMatchObject({ code: "invalid_input" });

    await expect(
      crudFns.insert({
        data: {
          workspace_id: WORKSPACE_ID,
          individual_id: INDIVIDUAL_ID,
          body: { type: "doc", content: [] },
          body_text: "x",
          body_schema_version: 1,
        },
        upsert: true,
      }),
    ).rejects.toMatchObject({ code: "unsupported_operation" });

    await expect(crudFns.delete({ id: COMMENT_ID })).rejects.toMatchObject({
      code: "unsupported_operation",
    });
    await expect(
      crudFns.bulkDelete({ ids: [COMMENT_ID] }),
    ).rejects.toMatchObject({ code: "unsupported_operation" });
  });

  it("routes createRdbCrudClient through an injected test SyncHost and preserves REST for unbound tables", async () => {
    const harness = _createInMemorySyncHost();
    _mockRestGetById(null);
    _setGlobalTestHost({
      host: harness.host,
      getHostForTable: (tableName) => {
        return tableName === "comments" ? harness.host : undefined;
      },
    });

    const commentClient = createRdbCrudClient({
      modelName: "Comment",
      tableName: "comments",
      dbTablePrimaryKey: "id",
      parsers: CommentParsers,
    });
    const reactionClient = createRdbCrudClient({
      modelName: "CommentReaction",
      tableName: "comment_reactions",
      dbTablePrimaryKey: "id",
      parsers: CommentReactionParsers,
    });

    const inserted = await commentClient.insert({
      data: {
        workspaceId: WORKSPACE_ID,
        individualId: INDIVIDUAL_ID,
        body: _loadWireFixture().values.structuredDocument,
        bodyText: "via createRdbCrudClient",
        bodySchemaVersion: 1,
      },
    });
    expect(inserted.bodyText).toBe("via createRdbCrudClient");
    expect(restFrom).not.toHaveBeenCalled();

    const edited = await commentClient.update({
      id: inserted.id,
      data: { bodyText: "edited via createRdbCrudClient" },
    });
    expect(edited.bodyText).toBe("edited via createRdbCrudClient");
    expect(restFrom).not.toHaveBeenCalled();

    const unboundResult = await reactionClient.getById({ id: REACTION_ID });
    expect(unboundResult).toBeUndefined();
    expect(restFrom).toHaveBeenCalledWith("comment_reactions");

    const received: Array<{ seq: number; tables: string[] }> = [];
    const unsubscribe = harness.host.observe((seq, tables) => {
      received.push({ seq, tables });
    });
    harness.emitChange(3, ["comments"]);
    unsubscribe();
    harness.emitChange(4, ["comments"]);
    expect(received).toEqual([{ seq: 3, tables: ["comments"] }]);
  });

  it("ignores the global SyncHost hook when PROD is true or in ordinary dev mode", async () => {
    const harness = _createInMemorySyncHost();
    const restComment = _buildDbCommentRow({
      id: COMMENT_ID,
      body_text: "served from REST",
    });
    _mockRestGetById(restComment);
    _setGlobalTestHost({
      host: harness.host,
      getHostForTable: () => {
        return harness.host;
      },
    });

    const env = import.meta.env as Record<string, unknown>;
    const originalProd = env.PROD;
    const originalMode = env.MODE;
    const originalMock = env.VITE_OFFLINE_CHAT_MOCK;
    try {
      // Production build must ignore the global hook even if MODE/mock were set.
      env.PROD = true;
      env.MODE = "test";
      env.VITE_OFFLINE_CHAT_MOCK = "true";
      const prodClient = createRdbCrudClient({
        modelName: "Comment",
        tableName: "comments",
        dbTablePrimaryKey: "id",
        parsers: CommentParsers,
      });
      const prodRow = await prodClient.getById({ id: COMMENT_ID });
      expect(prodRow?.bodyText).toBe("served from REST");
      expect(restFrom).toHaveBeenCalledWith("comments");
      expect(harness.requests).toEqual([]);

      restFrom.mockClear();

      // Ordinary dev mode without VITE_OFFLINE_CHAT_MOCK must ignore the hook.
      env.PROD = false;
      env.MODE = "development";
      env.VITE_OFFLINE_CHAT_MOCK = undefined;
      const devClient = createRdbCrudClient({
        modelName: "Comment",
        tableName: "comments",
        dbTablePrimaryKey: "id",
        parsers: CommentParsers,
      });
      const devRow = await devClient.getById({ id: COMMENT_ID });
      expect(devRow?.bodyText).toBe("served from REST");
      expect(restFrom).toHaveBeenCalledWith("comments");
      expect(harness.requests).toEqual([]);
    } finally {
      env.PROD = originalProd;
      env.MODE = originalMode;
      env.VITE_OFFLINE_CHAT_MOCK = originalMock;
    }
  });
});
