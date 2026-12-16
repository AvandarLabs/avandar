/**
 * Tests that each cascaded row count reads its own table and user column, and
 * leaves out the rows in workspaces the user owns. The fake client answers a
 * head count request with the number of rows its filters keep.
 */
import { OtherWorkspaceRowCounts } from "@ava-cli/UserCli/UserDeleteCli/UserFootprintReader/OtherWorkspaceRowCounts/OtherWorkspaceRowCounts";
import { describe, expect, it } from "vitest";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { CascadedRowKind } from "@ava-cli/UserCli/UserDeleteCli/UserFootprint/UserFootprint.types";

const USER_ID = "user-deleted";
const OWNED_WORKSPACE_ID = "workspace-owned";

type FakeRow = Readonly<Record<string, string>>;

function _createFakeCountQuery(rows: readonly FakeRow[]) {
  const filter = (isKept: (row: FakeRow) => boolean) => {
    return _createFakeCountQuery(rows.filter(isKept));
  };
  const query = {
    select: () => {
      return query;
    },
    throwOnError: () => {
      return query;
    },
    eq: (column: string, value: string) => {
      return filter((row) => {
        return row[column] === value;
      });
    },
    // Only the `not.in.(a,b)` form the counts send.
    not: (column: string, _operator: "in", value: string) => {
      const excluded = new Set(value.slice(1, -1).split(","));
      return filter((row) => {
        return !excluded.has(row[column] ?? "");
      });
    },
    then: (
      onFulfilled: (response: Readonly<{ count: number }>) => unknown,
      onRejected?: (reason: unknown) => unknown,
    ) => {
      return Promise.resolve({ count: rows.length }).then(
        onFulfilled,
        onRejected,
      );
    },
  };
  return query;
}

function _createFakeClient(
  tables: Readonly<Record<string, readonly FakeRow[]>>,
): AvaSupabaseDBClient {
  // A fake of only the head counts OtherWorkspaceRowCounts sends.
  // SupabaseClient is far too large to implement in a test, so this one cast
  // is unavoidable.
  return {
    from: (table: string) => {
      return _createFakeCountQuery(tables[table] ?? []);
    },
  } as unknown as AvaSupabaseDBClient;
}

describe("OtherWorkspaceRowCounts.readCascadedRowCounts", () => {
  it.each<
    Readonly<{
      kind: CascadedRowKind;
      table: string;
      userColumn: string;
      workspaceIdColumn: string;
    }>
  >([
    {
      kind: "commentReaction",
      table: "comment_reactions",
      userColumn: "user_id",
      workspaceIdColumn: "workspace_id",
    },
    {
      kind: "commentMention",
      table: "comment_mentions",
      userColumn: "mentioned_user_id",
      workspaceIdColumn: "workspace_id",
    },
    {
      kind: "sentInvite",
      table: "workspace_invites",
      userColumn: "invited_by",
      workspaceIdColumn: "workspace_id",
    },
    {
      // The fake flattens the embedded user group's column into the row.
      kind: "userGroupMembership",
      table: "user_group_memberships",
      userColumn: "user_id",
      workspaceIdColumn: "user_groups.workspace_id",
    },
  ])(
    "counts the user's $kind rows outside the workspaces they own",
    async ({ kind, table, userColumn, workspaceIdColumn }) => {
      const supabaseAdminClient = _createFakeClient({
        [table]: [
          { [userColumn]: USER_ID, [workspaceIdColumn]: OWNED_WORKSPACE_ID },
          { [userColumn]: USER_ID, [workspaceIdColumn]: "workspace-other" },
          {
            [userColumn]: "user-other",
            [workspaceIdColumn]: "workspace-other",
          },
        ],
      });

      const counts = await OtherWorkspaceRowCounts.readCascadedRowCounts({
        supabaseAdminClient,
        userId: USER_ID,
        ownedWorkspaceIds: new Set([OWNED_WORKSPACE_ID]),
      });

      expect(counts[kind]).toBe(1);
    },
  );
});
