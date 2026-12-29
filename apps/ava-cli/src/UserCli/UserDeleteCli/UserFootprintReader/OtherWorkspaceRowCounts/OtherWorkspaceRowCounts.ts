import {
  CASCADED_ROW_KINDS,
  CLEARED_ROW_KINDS,
} from "@ava-cli/UserCli/UserDeleteCli/UserFootprint/UserFootprint.constants";
import { COUNT_ONLY } from "@ava-cli/UserCli/UserDeleteCli/UserFootprintReader/UserFootprintReader.constants";
import { makeObjectFromEntries } from "@avandar/utils";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type {
  CascadedRowKind,
  ClearedRowKind,
  UserFootprint,
} from "@ava-cli/UserCli/UserDeleteCli/UserFootprint/UserFootprint.types";

/**
 * The user whose rows are counted, and the ids of the workspaces they own,
 * whose rows every count leaves out.
 */
type RowCountOptions = Readonly<{
  supabaseAdminClient: AvaSupabaseDBClient;
  userId: string;
  ownedWorkspaceIds: ReadonlySet<string>;
}>;

type CountResponse = PromiseLike<Readonly<{ count: number | null }>>;

/**
 * A count of the user's rows in one table, which `_countOutsideWorkspaces`
 * narrows to the workspaces the user does not own before it runs.
 */
type UserRowCountQuery = CountResponse &
  Readonly<{
    not: (column: string, operator: "in", value: string) => CountResponse;
  }>;

type UserRowCountQueryMaker = (
  supabaseAdminClient: AvaSupabaseDBClient,
  userId: string,
) => UserRowCountQuery;

/**
 * For each cleared row kind, the count of rows whose foreign key names the
 * user. Each kind keeps the user in its own column.
 */
const CLEARED_ROW_COUNT_QUERIES: Readonly<
  Record<ClearedRowKind, UserRowCountQueryMaker>
> = {
  comment: (supabaseAdminClient, userId) => {
    return supabaseAdminClient
      .from("comments")
      .select("id", COUNT_ONLY)
      .eq("author_user_id", userId)
      .throwOnError();
  },
  commentRevision: (supabaseAdminClient, userId) => {
    return supabaseAdminClient
      .from("comment_revisions")
      .select("id", COUNT_ONLY)
      .eq("revised_by_user_id", userId)
      .throwOnError();
  },
  activityEvent: (supabaseAdminClient, userId) => {
    return supabaseAdminClient
      .from("activity_events")
      .select("id", COUNT_ONLY)
      .eq("actor_user_id", userId)
      .throwOnError();
  },
  connection: (supabaseAdminClient, userId) => {
    return supabaseAdminClient
      .from("connections")
      .select("id", COUNT_ONLY)
      .eq("created_by", userId)
      .throwOnError();
  },
  pluginInstallation: (supabaseAdminClient, userId) => {
    return supabaseAdminClient
      .from("plugin_installations")
      .select("id", COUNT_ONLY)
      .eq("installed_by", userId)
      .throwOnError();
  },
  pluginContentImport: (supabaseAdminClient, userId) => {
    return supabaseAdminClient
      .from("plugin_content_imports")
      .select("id", COUNT_ONLY)
      .eq("imported_by", userId)
      .throwOnError();
  },
  pluginDataSlotBinding: (supabaseAdminClient, userId) => {
    return supabaseAdminClient
      .from("plugin_data_slot_bindings")
      .select("id", COUNT_ONLY)
      .eq("bound_by", userId)
      .throwOnError();
  },
};

/**
 * For each cascaded row kind, the count of rows whose foreign key names the
 * user, and the column naming each row's workspace. A user group membership
 * has no `workspace_id`, so its count joins its group's.
 */
const CASCADED_ROW_COUNT_QUERIES: Readonly<
  Record<
    CascadedRowKind,
    Readonly<{ workspaceIdColumn: string; makeQuery: UserRowCountQueryMaker }>
  >
> = {
  commentReaction: {
    workspaceIdColumn: "workspace_id",
    makeQuery: (supabaseAdminClient, userId) => {
      return supabaseAdminClient
        .from("comment_reactions")
        .select("id", COUNT_ONLY)
        .eq("user_id", userId)
        .throwOnError();
    },
  },
  commentMention: {
    workspaceIdColumn: "workspace_id",
    makeQuery: (supabaseAdminClient, userId) => {
      return supabaseAdminClient
        .from("comment_mentions")
        .select("comment_id", COUNT_ONLY)
        .eq("mentioned_user_id", userId)
        .throwOnError();
    },
  },
  sentInvite: {
    workspaceIdColumn: "workspace_id",
    makeQuery: (supabaseAdminClient, userId) => {
      return supabaseAdminClient
        .from("workspace_invites")
        .select("id", COUNT_ONLY)
        .eq("invited_by", userId)
        .throwOnError();
    },
  },
  userGroupMembership: {
    workspaceIdColumn: "user_groups.workspace_id",
    makeQuery: (supabaseAdminClient, userId) => {
      return supabaseAdminClient
        .from("user_group_memberships")
        .select("id, user_groups!inner(workspace_id)", COUNT_ONLY)
        .eq("user_id", userId)
        .throwOnError();
    },
  },
};

/** Runs a count of the user's rows, leaving out the user's own workspaces. */
async function _countOutsideWorkspaces(
  options: Readonly<{
    query: UserRowCountQuery;
    ownedWorkspaceIds: ReadonlySet<string>;
    workspaceIdColumn?: string;
  }>,
): Promise<number> {
  const { query, ownedWorkspaceIds } = options;
  const { count } = await (ownedWorkspaceIds.size === 0
    ? query
    : query.not(
        options.workspaceIdColumn ?? "workspace_id",
        "in",
        `(${[...ownedWorkspaceIds].join(",")})`,
      ));
  return count ?? 0;
}

async function _readClearedRowCounts(
  options: RowCountOptions,
): Promise<Record<ClearedRowKind, number>> {
  const { supabaseAdminClient: client, userId, ownedWorkspaceIds } = options;
  const countsByKind = await Promise.all(
    CLEARED_ROW_KINDS.map(async (kind) => {
      const numRows = await _countOutsideWorkspaces({
        query: CLEARED_ROW_COUNT_QUERIES[kind](client, userId),
        ownedWorkspaceIds,
      });
      return [kind, numRows] as const;
    }),
  );
  return makeObjectFromEntries(countsByKind);
}

async function _readCascadedRowCounts(
  options: RowCountOptions,
): Promise<Record<CascadedRowKind, number>> {
  const { supabaseAdminClient: client, userId, ownedWorkspaceIds } = options;
  const countsByKind = await Promise.all(
    CASCADED_ROW_KINDS.map(async (kind) => {
      const { workspaceIdColumn, makeQuery } = CASCADED_ROW_COUNT_QUERIES[kind];
      const numRows = await _countOutsideWorkspaces({
        query: makeQuery(client, userId),
        ownedWorkspaceIds,
        workspaceIdColumn,
      });
      return [kind, numRows] as const;
    }),
  );
  return makeObjectFromEntries(countsByKind);
}

async function _readMembershipCounts(
  options: RowCountOptions,
): Promise<Pick<UserFootprint, "otherMembershipCount" | "shareGrantCount">> {
  const { supabaseAdminClient: client, userId, ownedWorkspaceIds } = options;
  const [otherMembershipCount, shareGrantCount] = await Promise.all([
    _countOutsideWorkspaces({
      query: client
        .from("workspace_memberships")
        .select("id", COUNT_ONLY)
        .eq("user_id", userId)
        .throwOnError(),
      ownedWorkspaceIds,
    }),
    _countOutsideWorkspaces({
      query: client
        .from("resource_shares")
        .select("id", COUNT_ONLY)
        .eq("principal_type", "user")
        .eq("principal_id", userId)
        .throwOnError(),
      ownedWorkspaceIds,
    }),
  ]);
  return { otherMembershipCount, shareGrantCount };
}

/**
 * Counts the user's rows in workspaces the user does not own, one head count
 * per kind, so each count is exact at any size. It changes nothing.
 *
 * Called by `OtherWorkspaceFactsReader.read`, which spreads these counts into
 * the facts it returns for the plan.
 */
export const OtherWorkspaceRowCounts = {
  /** Rows the deletion keeps, with the user cleared, by cleared row kind. */
  readClearedRowCounts: _readClearedRowCounts,

  /** Rows the auth delete's cascade removes, by cascaded row kind. */
  readCascadedRowCounts: _readCascadedRowCounts,

  /** The user's memberships and share grants in other workspaces. */
  readMembershipCounts: _readMembershipCounts,
};
