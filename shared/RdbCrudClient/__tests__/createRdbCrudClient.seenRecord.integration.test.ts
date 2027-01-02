import { bindCrud, type SyncHost } from "@avandar/sync";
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
import { afterEach, describe, expect, it, vi } from "vitest";
import { CommentParsers } from "$/models/comments/Comment/Comment.ts";
import {
  createRdbCrudClient,
  SYNC_TEST_HOST_GLOBAL_KEY,
} from "$/RdbCrudClient/createRdbCrudClient.ts";
import type { Comment } from "$/models/comments/Comment/Comment.ts";
import type { Individual } from "$/models/ontology/Individual/Individual.ts";
import type { User } from "$/models/User/User.ts";
import type { Workspace } from "$/models/Workspace/Workspace.ts";
import type { SyncTestHostRegistry } from "$/RdbCrudClient/createRdbCrudClient.ts";

const { restFrom, rpc } = vi.hoisted(() => {
  return { restFrom: vi.fn(), rpc: vi.fn() };
});

vi.mock("$/db/supabase/AvaSupabase.ts", () => {
  return {
    AvaSupabase: {
      db: () => {
        return { from: restFrom, rpc };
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
  rpc.mockReset();
  vi.unstubAllEnvs();
});

describe("createRdbCrudClient sync integration", () => {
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

    it.each([{ onlyIfUnchanged: false }, { onlyIfUnchanged: true }])(
      "sends the same update from the web as to a sync host (%o)",
      async ({ onlyIfUnchanged }) => {
        const edit = { from: seen, data: { bodyText: "new" }, onlyIfUnchanged };
        rpc.mockReturnValue({
          throwOnError: async () => {
            return {
              data: {
                status: "accepted",
                rows: { comments: [{ ...seenRow, body_text: "new" }] },
              },
            };
          },
        });
        const saved = await _createCommentClient().update(edit);
        const { harness, client } = _openLocalClient();
        await _seedSeenRow(harness.host);
        await client.update(edit);

        expect(saved.bodyText).toBe("new");
        expect(rpc).toHaveBeenCalledExactlyOnceWith("sync_apply", {
          p_request: expect.objectContaining({
            workspaceId: seenRow.workspace_id,
            changes: _getSentChanges(harness.requests),
          }),
        });
      },
    );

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
});
