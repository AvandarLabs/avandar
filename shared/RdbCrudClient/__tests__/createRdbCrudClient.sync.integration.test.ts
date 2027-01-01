import { createModelCrudClient } from "@avandar/clients";
import {
  bindCrud,
  type SyncHost,
  type SyncPendingOutcome,
} from "@avandar/sync";
import {
  BindCrudTestHarness,
  TEST_AUTHOR_ID,
  TEST_BASE_TIMESTAMP,
  TEST_COMMENT_ID,
  TEST_INDIVIDUAL_ID,
  TEST_WORKSPACE_ID,
} from "@sync/src/bindCrud/__tests__/BindCrudTestHarness.ts";
/**
 * Verifies `createRdbCrudClient` test-only `SyncHost` injection, REST fallback
 * for unbound tables, PROD/dev guards, and `CommentParsers` round-trip parity
 * against `packages/shared/sync/fixtures/wire.json`.
 */
import { BindCrudWireFixture } from "@sync/src/bindCrud/__tests__/BindCrudWireFixture.ts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CommentParsers } from "$/models/comments/Comment/Comment.ts";
import { CommentReactionParsers } from "$/models/comments/CommentReaction/CommentReaction.ts";
import {
  createRdbCrudClient,
  getSyncPendingOutcomesForTable,
  SYNC_TEST_HOST_GLOBAL_KEY,
} from "$/RdbCrudClient/createRdbCrudClient.ts";
import type { Comment } from "$/models/comments/Comment/Comment.ts";
import type { CommentReaction } from "$/models/comments/CommentReaction/CommentReaction.ts";
import type { Individual } from "$/models/ontology/Individual/Individual.ts";
import type { User } from "$/models/User/User.ts";
import type { Workspace } from "$/models/Workspace/Workspace.ts";
import type { SyncTestHostRegistry } from "$/RdbCrudClient/createRdbCrudClient.ts";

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

const WORKSPACE_ID = TEST_WORKSPACE_ID as Workspace.Id;
const INDIVIDUAL_ID = TEST_INDIVIDUAL_ID as Individual.Id;
const AUTHOR_ID = TEST_AUTHOR_ID as User.Id;
const COMMENT_ID = TEST_COMMENT_ID as Comment.Id;
const REACTION_ID =
  "55555555-5555-4555-8555-555555555551" as CommentReaction.Id;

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
    created_at: TEST_BASE_TIMESTAMP,
    updated_at: TEST_BASE_TIMESTAMP,
    edited_at: null,
    deleted_at: null,
    ...overrides,
  };
}

function _setGlobalTestHost(registry: SyncTestHostRegistry | undefined): void {
  if (registry === undefined) {
    vi.unstubAllGlobals();
    return;
  }
  vi.stubGlobal(SYNC_TEST_HOST_GLOBAL_KEY, registry);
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
  vi.unstubAllEnvs();
});

describe("createRdbCrudClient sync integration", () => {
  it("reads pending outcomes for bound tables via getSyncPendingOutcomesForTable and returns empty for unbound tables or PROD/dev", async () => {
    const { host } = BindCrudTestHarness.createInMemorySyncHost();
    const pending: SyncPendingOutcome = {
      operationId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      state: "sending",
      outcome: "unconfirmed_send",
    };
    _setGlobalTestHost({
      getHostForTable: (tableName) => {
        return tableName === "comments" ? host : undefined;
      },
      getPendingOutcomes: () => {
        return Promise.resolve([pending]);
      },
    });

    expect(await getSyncPendingOutcomesForTable("comments")).toEqual([pending]);
    expect(await getSyncPendingOutcomesForTable("comment_reactions")).toEqual(
      [],
    );

    vi.stubEnv("PROD", true);
    vi.stubEnv("VITE_OFFLINE_CHAT_MOCK", "true");
    expect(await getSyncPendingOutcomesForTable("comments")).toEqual([]);

    vi.stubEnv("PROD", false);
    vi.stubEnv("MODE", "development");
    vi.stubEnv("VITE_OFFLINE_CHAT_MOCK", undefined);
    expect(await getSyncPendingOutcomesForTable("comments")).toEqual([]);
  });

  it("routes createRdbCrudClient through an injected test SyncHost and preserves REST for unbound tables", async () => {
    const harness = BindCrudTestHarness.createInMemorySyncHost();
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
        body: BindCrudWireFixture.loadWireValuesFixture().values
          .structuredDocument,
        bodyText: "via createRdbCrudClient",
        bodySchemaVersion: 1,
      },
    });
    expect(inserted.bodyText).toBe("via createRdbCrudClient");
    expect(restFrom).not.toHaveBeenCalled();

    const edited = await commentClient.update({
      from: inserted,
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

  describe("for a record that the person saw", () => {
    const seenRow = _buildDbCommentRow();
    const seen = CommentParsers.fromDBReadToModelRead(seenRow);

    function _createCommentClient() {
      return createRdbCrudClient({
        modelName: "Comment",
        tableName: "comments",
        dbTablePrimaryKey: "id",
        parsers: CommentParsers,
      });
    }

    /** Opens a client on a host that holds the seen row. */
    function _openLocalClient() {
      const harness = BindCrudTestHarness.createInMemorySyncHost();
      _setGlobalTestHost({
        host: harness.host,
        getHostForTable: () => {
          return harness.host;
        },
      });
      return { harness, client: _createCommentClient() };
    }

    async function _seedSeenRow(host: SyncHost): Promise<void> {
      await _bindCommentCrud(host).insert({ data: seenRow });
    }

    function _getSentChanges(
      requests: ReturnType<
        typeof BindCrudTestHarness.createInMemorySyncHost
      >["requests"],
    ) {
      // The first operation is the insert that seeds the row.
      return requests
        .filter(BindCrudTestHarness.isSyncOperation)
        .slice(1)
        .flatMap((operation) => {
          return operation.changes;
        });
    }

    it("changes one field on the web by the key of the record", async () => {
      const update = vi.fn();
      const eq = vi.fn();
      restFrom.mockReturnValue({
        update: update.mockReturnValue({
          eq: eq.mockReturnValue({
            select: () => {
              return {
                single: () => {
                  return {
                    throwOnError: async () => {
                      return { data: { ...seenRow, body_text: "new" } };
                    },
                  };
                },
              };
            },
          }),
        }),
      });

      const saved = await _createCommentClient().update({
        from: seen,
        data: { bodyText: "new" },
      });

      expect(saved.bodyText).toBe("new");
      expect(update).toHaveBeenCalledExactlyOnceWith({ body_text: "new" });
      expect(eq).toHaveBeenCalledExactlyOnceWith("id", COMMENT_ID);
    });

    it("refuses an edit on the web that needs an unchanged record", async () => {
      await expect(
        _createCommentClient().update({
          from: seen,
          data: { bodyText: "new" },
          onlyIfUnchanged: true,
        }),
      ).rejects.toThrow(
        "This data store cannot check whether a record is unchanged.",
      );
      expect(restFrom).not.toHaveBeenCalled();
    });

    it("sends the seen value of the one changed field to a sync host", async () => {
      const { harness, client } = _openLocalClient();
      await _seedSeenRow(harness.host);

      await client.update({ from: seen, data: { bodyText: "new" } });

      expect(_getSentChanges(harness.requests)).toEqual([
        {
          table: "comments",
          key: COMMENT_ID,
          kind: "update",
          data: { body_text: "new" },
          from: { body_text: "ok" },
        },
      ]);
    });

    it("sends the whole record to a sync host when it must be unchanged", async () => {
      const { harness, client } = _openLocalClient();
      await _seedSeenRow(harness.host);

      await client.update({
        from: seen,
        data: { bodyText: "new" },
        onlyIfUnchanged: true,
      });

      expect(_getSentChanges(harness.requests)).toEqual([
        {
          table: "comments",
          key: COMMENT_ID,
          kind: "update",
          data: { body_text: "new" },
          from: seenRow,
          onlyIfUnchanged: true,
        },
      ]);
    });

    it("still hides a comment with an update, and deletes it with the whole record", async () => {
      const { harness, client } = _openLocalClient();
      await _seedSeenRow(harness.host);

      const hidden = await client.update({
        from: seen,
        data: { deletedAt: TEST_BASE_TIMESTAMP },
      });
      expect(await client.getById({ id: seen.id })).toEqual(hidden);
      await client.delete({ from: hidden });

      expect(_getSentChanges(harness.requests)).toEqual([
        {
          table: "comments",
          key: COMMENT_ID,
          kind: "update",
          data: { deleted_at: TEST_BASE_TIMESTAMP },
          from: { deleted_at: null },
        },
        {
          table: "comments",
          key: COMMENT_ID,
          kind: "delete",
          from: { ...seenRow, deleted_at: TEST_BASE_TIMESTAMP },
        },
      ]);
      expect(await client.getById({ id: seen.id })).toBeUndefined();
    });
  });

  it("ignores the global SyncHost hook when PROD is true or in ordinary dev mode", async () => {
    const harness = BindCrudTestHarness.createInMemorySyncHost();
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
      // A production build ignores the global hook even with MODE/mock set.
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

  it("round-trips wire.json structured document, null vs missing, UUIDs, timestamps, and scalars through CommentParsers", async () => {
    const fixture = BindCrudWireFixture.loadWireValuesFixture().values;
    const harness = BindCrudTestHarness.createInMemorySyncHost();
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
      insertOp && BindCrudTestHarness.isSyncOperation(insertOp)
        ? insertOp.changes[0]?.data?.deleted_at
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
      from: (await crudFns.getById({ id: created.id }))!,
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

  it("rejects invalid wire.json UUIDs and timestamps in CommentParsers", () => {
    const fixture = BindCrudWireFixture.loadWireValuesFixture().values;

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
  });
});
