/**
 * Verifies that an update and a delete through `createRdbCrudClient` send the
 * values that the person saw, to a sync host and the same from the web.
 */
import { prop } from "@avandar/utils";
import {
  BindCrudTestHarness,
  TEST_BASE_TIMESTAMP,
} from "@sync/src/bindCrud/__tests__/BindCrudTestHarness.ts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CommentParsers } from "$/models/comments/Comment/Comment.ts";
import {
  bindCommentCrud,
  buildDbCommentRow,
  COMMENT_ID,
  setGlobalTestHost,
} from "$/RdbCrudClient/__tests__/commentCrudFixtures.ts";
import { createRdbCrudClient } from "$/RdbCrudClient/createRdbCrudClient.ts";
import type { SyncChange, SyncHost } from "@avandar/sync";
import type { FakeHostHarness } from "@sync/src/bindCrud/__tests__/BindCrudTestHarness.ts";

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

afterEach(() => {
  setGlobalTestHost(undefined);
  restFrom.mockReset();
  rpc.mockReset();
  vi.unstubAllEnvs();
});

describe("createRdbCrudClient for a record that the person saw", () => {
  const seenRow = buildDbCommentRow();
  const seen = CommentParsers.fromDBReadToModelRead(seenRow);

  const _createCommentClient = () => {
    return createRdbCrudClient({
      modelName: "Comment",
      tableName: "comments",
      dbTablePrimaryKey: "id",
      parsers: CommentParsers,
    });
  };

  /** Opens a client on a host that holds the seen row. */
  const _openLocalClient = () => {
    const harness = BindCrudTestHarness.createInMemorySyncHost();
    setGlobalTestHost({
      host: harness.host,
      getHostForTable: () => {
        return harness.host;
      },
    });
    return { harness, client: _createCommentClient() };
  };

  const _seedSeenRow = async (host: SyncHost): Promise<void> => {
    await bindCommentCrud(host).insert({ data: seenRow });
  };

  const _getSentChanges = (
    requests: FakeHostHarness["requests"],
  ): SyncChange[] => {
    // The first operation is the insert that seeds the row.
    return requests
      .filter(BindCrudTestHarness.isSyncOperation)
      .slice(1)
      .flatMap(prop("changes"));
  };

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
