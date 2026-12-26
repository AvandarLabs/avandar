import { OWNED_RESOURCE_KINDS } from "@ava-cli/UserCli/UserDeleteCli/UserFootprint/UserFootprint.constants";
import { OtherWorkspaceRowCounts } from "@ava-cli/UserCli/UserDeleteCli/UserFootprintReader/OtherWorkspaceRowCounts/OtherWorkspaceRowCounts";
import { OWNED_RESOURCE_TABLES } from "@ava-cli/UserCli/UserDeleteCli/UserFootprintReader/UserFootprintReader.constants";
import { makeBucketMap, makeObjectFromEntries, prop } from "@avandar/utils";
import { readAllRows } from "$/db/supabase/readAllRows";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type {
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
  | "cascadedRowCounts"
>;

/** Reads one page, `fromRow` to `toRow`, of rows naming their workspace. */
type WorkspaceIdPageReader = (
  fromRow: number,
  toRow: number,
) => PromiseLike<
  Readonly<{ data: Array<Readonly<{ workspace_id: string | null }>> | null }>
>;

/**
 * The workspace of each of the user's assigned cases and billed
 * subscriptions, one id per row.
 */
type MembershipWorkspaceIds = Readonly<{
  assignedCase: readonly string[];
  billing: readonly string[];
}>;

async function _readWorkspaceIds(
  readPage: WorkspaceIdPageReader,
): Promise<string[]> {
  const rows = await readAllRows(readPage);
  return rows.flatMap((row) => {
    return row.workspace_id === null ? [] : [row.workspace_id];
  });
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

async function _read(
  options: OtherWorkspaceReaderOptions,
): Promise<OtherWorkspaceFacts> {
  const [
    resourcesInOtherWorkspaces,
    googleSheetsInOtherWorkspaces,
    clearedRowCounts,
    cascadedRowCounts,
    membershipWorkspaceIds,
    membershipCounts,
  ] = await Promise.all([
    _readResourcesInOtherWorkspaces(options),
    _readGoogleSheetsInOtherWorkspaces(options),
    OtherWorkspaceRowCounts.readClearedRowCounts(options),
    OtherWorkspaceRowCounts.readCascadedRowCounts(options),
    _readMembershipWorkspaceIds(options),
    OtherWorkspaceRowCounts.readMembershipCounts(options),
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
    cascadedRowCounts,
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
 * the rows there that block the deletion, the rows it would only clear, and
 * the rows the auth delete's cascade removes. It changes nothing.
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
