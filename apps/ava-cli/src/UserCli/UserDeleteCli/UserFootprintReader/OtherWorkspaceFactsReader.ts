import {
  CLEARED_ROW_KINDS,
  OWNED_RESOURCE_KINDS,
} from "@ava-cli/UserCli/UserDeleteCli/UserFootprint/UserFootprint.constants";
import {
  COUNT_ONLY,
  OWNED_RESOURCE_TABLES,
} from "@ava-cli/UserCli/UserDeleteCli/UserFootprintReader/UserFootprintReader.constants";
import { makeBucketMap, makeObjectFromEntries, prop } from "@avandar/utils";
import { readAllRows } from "$/db/supabase/readAllRows";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type {
  ClearedRowKind,
  OwnedResourceKind,
  UserFootprint,
  WorkspaceRowCount,
} from "@ava-cli/UserCli/UserDeleteCli/UserFootprint/UserFootprint.types";

/**
 * What `OtherWorkspaceFactsReader.read` reads for: the user, and the ids of
 * the workspaces they own, whose rows it leaves out.
 */
export type OtherWorkspaceReaderOptions = Readonly<{
  supabaseAdminClient: AvaSupabaseDBClient;
  userId: string;
  ownedWorkspaceIds: ReadonlySet<string>;
}>;

/**
 * The parts of a user's footprint that lie in other people's workspaces,
 * which `UserFootprintReader.read` spreads into the footprint it returns.
 */
export type OtherWorkspaceFacts = Pick<
  UserFootprint,
  | "resourcesInOtherWorkspaces"
  | "assignedCasesInOtherWorkspaces"
  | "billingOwnerOfOtherWorkspaceIds"
  | "googleSheetsInOtherWorkspaces"
  | "otherMembershipCount"
  | "shareGrantCount"
  | "clearedRowCounts"
>;

/** Reads one page, `fromRow` to `toRow`, of rows naming their workspace. */
type WorkspaceIdPageReader = (
  fromRow: number,
  toRow: number,
) => PromiseLike<
  Readonly<{ data: Array<Readonly<{ workspace_id: string | null }>> | null }>
>;

type CountResponse = PromiseLike<Readonly<{ count: number | null }>>;

/**
 * A count of the user's rows in one table, which `_countOutsideWorkspaces`
 * narrows to the workspaces the user does not own before it runs.
 */
type UserRowCountQuery = CountResponse &
  Readonly<{
    not: (
      column: "workspace_id",
      operator: "in",
      value: string,
    ) => CountResponse;
  }>;

/**
 * The workspace of each of the user's assigned cases and billed
 * subscriptions, one id per row.
 */
type MembershipWorkspaceIds = Readonly<{
  assignedCase: readonly string[];
  billing: readonly string[];
}>;

/**
 * For each cleared row kind, the count of rows whose foreign key names the
 * user. Each kind keeps the user in its own column.
 */
const CLEARED_ROW_COUNT_QUERIES: Readonly<
  Record<
    ClearedRowKind,
    (
      supabaseAdminClient: AvaSupabaseDBClient,
      userId: string,
    ) => UserRowCountQuery
  >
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

async function _readWorkspaceIds(
  readPage: WorkspaceIdPageReader,
): Promise<string[]> {
  const rows = await readAllRows(readPage);
  return rows.flatMap((row) => {
    return row.workspace_id === null ? [] : [row.workspace_id];
  });
}

/** Runs a count of the user's rows, leaving out the user's own workspaces. */
async function _countOutsideWorkspaces(
  options: Readonly<{
    query: UserRowCountQuery;
    ownedWorkspaceIds: ReadonlySet<string>;
  }>,
): Promise<number> {
  const { query, ownedWorkspaceIds } = options;
  const { count } = await (ownedWorkspaceIds.size === 0
    ? query
    : query.not("workspace_id", "in", `(${[...ownedWorkspaceIds].join(",")})`));
  return count ?? 0;
}

function _countPerOtherWorkspace(
  options: Readonly<{
    workspaceIds: readonly string[];
    ownedWorkspaceIds: ReadonlySet<string>;
  }>,
): WorkspaceRowCount[] {
  const rowsByWorkspaceId = makeBucketMap(
    options.workspaceIds.filter((workspaceId) => {
      return !options.ownedWorkspaceIds.has(workspaceId);
    }),
  );
  return [...rowsByWorkspaceId].map(([workspaceId, rows]) => {
    return { workspaceId, numRows: rows.length };
  });
}

async function _readResourcesInOtherWorkspaces(
  options: OtherWorkspaceReaderOptions,
): Promise<Record<OwnedResourceKind, WorkspaceRowCount[]>> {
  const { supabaseAdminClient: client, userId, ownedWorkspaceIds } = options;
  const countsByKind = await Promise.all(
    OWNED_RESOURCE_KINDS.map(async (kind) => {
      const workspaceIds = await _readWorkspaceIds((fromRow, toRow) => {
        return client
          .from(OWNED_RESOURCE_TABLES[kind])
          .select("workspace_id")
          .eq("owner_id", userId)
          .order("id")
          .range(fromRow, toRow)
          .throwOnError();
      });
      return [
        kind,
        _countPerOtherWorkspace({ workspaceIds, ownedWorkspaceIds }),
      ] as const;
    }),
  );
  return makeObjectFromEntries(countsByKind);
}

async function _readClearedRowCounts(
  options: OtherWorkspaceReaderOptions,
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

/**
 * Google Sheets datasets in other people's workspaces that read through this
 * user's Google connection. Their `google_account_id` foreign key would block
 * the auth delete, which cascades to the user's tokens.
 */
async function _readGoogleSheetsInOtherWorkspaces(
  options: OtherWorkspaceReaderOptions,
): Promise<WorkspaceRowCount[]> {
  const { supabaseAdminClient: client, userId, ownedWorkspaceIds } = options;
  const tokens = await readAllRows((fromRow, toRow) => {
    return client
      .from("tokens__google")
      .select("google_account_id")
      .eq("user_id", userId)
      .order("id")
      .range(fromRow, toRow)
      .throwOnError();
  });
  const googleAccountIds = tokens.map(prop("google_account_id"));
  if (googleAccountIds.length === 0) {
    return [];
  }
  const workspaceIds = await _readWorkspaceIds((fromRow, toRow) => {
    return client
      .from("datasets__google_sheets")
      .select("workspace_id")
      .in("google_account_id", googleAccountIds)
      .order("id")
      .range(fromRow, toRow)
      .throwOnError();
  });
  return _countPerOtherWorkspace({ workspaceIds, ownedWorkspaceIds });
}

async function _readMembershipWorkspaceIds(
  options: OtherWorkspaceReaderOptions,
): Promise<MembershipWorkspaceIds> {
  const { supabaseAdminClient: client, userId } = options;
  const [assignedCase, billing] = await Promise.all([
    _readWorkspaceIds((fromRow, toRow) => {
      return client
        .from("individuals")
        .select("workspace_id")
        .eq("assigned_to", userId)
        .order("id")
        .range(fromRow, toRow)
        .throwOnError();
    }),
    _readWorkspaceIds((fromRow, toRow) => {
      return client
        .from("subscriptions")
        .select("workspace_id")
        .eq("subscription_owner_id", userId)
        .order("id")
        .range(fromRow, toRow)
        .throwOnError();
    }),
  ]);
  return { assignedCase, billing };
}

async function _readMembershipCounts(
  options: OtherWorkspaceReaderOptions,
): Promise<
  Pick<OtherWorkspaceFacts, "otherMembershipCount" | "shareGrantCount">
> {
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

async function _read(
  options: OtherWorkspaceReaderOptions,
): Promise<OtherWorkspaceFacts> {
  const [
    resourcesInOtherWorkspaces,
    googleSheetsInOtherWorkspaces,
    clearedRowCounts,
    membershipWorkspaceIds,
    membershipCounts,
  ] = await Promise.all([
    _readResourcesInOtherWorkspaces(options),
    _readGoogleSheetsInOtherWorkspaces(options),
    _readClearedRowCounts(options),
    _readMembershipWorkspaceIds(options),
    _readMembershipCounts(options),
  ]);
  const countElsewhere = (workspaceIds: readonly string[]) => {
    return _countPerOtherWorkspace({
      workspaceIds,
      ownedWorkspaceIds: options.ownedWorkspaceIds,
    });
  };
  return {
    resourcesInOtherWorkspaces,
    assignedCasesInOtherWorkspaces: countElsewhere(
      membershipWorkspaceIds.assignedCase,
    ),
    billingOwnerOfOtherWorkspaceIds: countElsewhere(
      membershipWorkspaceIds.billing,
    ).map(prop("workspaceId")),
    googleSheetsInOtherWorkspaces,
    ...membershipCounts,
    clearedRowCounts,
  };
}

function _getBlockingWorkspaceIds(facts: OtherWorkspaceFacts): string[] {
  const workspaceIds = [
    ...OWNED_RESOURCE_KINDS.flatMap((kind) => {
      return facts.resourcesInOtherWorkspaces[kind].map(prop("workspaceId"));
    }),
    ...facts.assignedCasesInOtherWorkspaces.map(prop("workspaceId")),
    ...facts.billingOwnerOfOtherWorkspaceIds,
    ...facts.googleSheetsInOtherWorkspaces.map(prop("workspaceId")),
  ];
  return [...new Set(workspaceIds)];
}

/**
 * Reads the parts of a user's footprint in workspaces the user does not own:
 * the rows there that block the deletion, and the rows it would only clear.
 * It changes nothing.
 *
 * Called by `UserFootprintReader.read`, which passes the owned workspace ids
 * so their rows are left out, and names each blocking workspace.
 */
export const OtherWorkspaceFactsReader = {
  /** Every fact about the user in workspaces outside `ownedWorkspaceIds`. */
  read: _read,

  /** Ids of the other people's workspaces that any blocker names. */
  getBlockingWorkspaceIds: _getBlockingWorkspaceIds,
};
