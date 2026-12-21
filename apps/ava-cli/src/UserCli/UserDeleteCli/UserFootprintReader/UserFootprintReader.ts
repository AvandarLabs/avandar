import { OWNED_RESOURCE_KINDS } from "@ava-cli/UserCli/UserDeleteCli/UserFootprint/UserFootprint.constants";
import { OtherWorkspaceFactsReader } from "@ava-cli/UserCli/UserDeleteCli/UserFootprintReader/OtherWorkspaceFactsReader";
import {
  COUNT_ONLY,
  OWNED_RESOURCE_TABLES,
} from "@ava-cli/UserCli/UserDeleteCli/UserFootprintReader/UserFootprintReader.constants";
import { makeObject, makeObjectFromEntries, prop } from "@avandar/utils";
import { readAllRows } from "$/db/supabase/readAllRows";
import { WorkspaceDeletion } from "$/workspaces/WorkspaceDeletion/WorkspaceDeletion";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { UserDeleteTarget } from "@ava-cli/UserCli/UserDeleteCli/runUserDelete/runUserDelete";
import type {
  FootprintUser,
  OwnedResourceKind,
  OwnedWorkspaceFootprint,
  UserFootprint,
} from "@ava-cli/UserCli/UserDeleteCli/UserFootprint/UserFootprint.types";

type ReaderOptions = Readonly<{
  supabaseAdminClient: AvaSupabaseDBClient;
  userId: string;
}>;

type OwnedWorkspaceRow = Readonly<{ id: string; name: string }>;

async function _countRows(
  query: PromiseLike<Readonly<{ count: number | null }>>,
): Promise<number> {
  const { count } = await query;
  return count ?? 0;
}

async function _readUser(options: ReaderOptions): Promise<FootprintUser> {
  const { data, error } =
    await options.supabaseAdminClient.auth.admin.getUserById(options.userId);
  if (error) {
    throw new Error(`Reading user ${options.userId} failed: ${error.message}`);
  }
  return {
    id: data.user.id,
    email: data.user.email,
    createdAt: data.user.created_at,
    lastSignInAt: data.user.last_sign_in_at,
  };
}

async function _readResourceCounts(
  options: Readonly<{
    supabaseAdminClient: AvaSupabaseDBClient;
    workspaceId: string;
  }>,
): Promise<Record<OwnedResourceKind, number>> {
  const { supabaseAdminClient: client, workspaceId } = options;
  const countsByKind = await Promise.all(
    OWNED_RESOURCE_KINDS.map(async (kind) => {
      const numRows = await _countRows(
        client
          .from(OWNED_RESOURCE_TABLES[kind])
          .select("id", COUNT_ONLY)
          .eq("workspace_id", workspaceId)
          .throwOnError(),
      );
      return [kind, numRows] as const;
    }),
  );
  return makeObjectFromEntries(countsByKind);
}

/** The workspace's subscription, or undefined when it has none. */
async function _readSubscription(
  options: Readonly<{
    supabaseAdminClient: AvaSupabaseDBClient;
    workspaceId: string;
  }>,
): Promise<OwnedWorkspaceFootprint["subscription"]> {
  const { data: subscription } = await options.supabaseAdminClient
    .from("subscriptions")
    .select("polar_subscription_id")
    .eq("workspace_id", options.workspaceId)
    .maybeSingle()
    .throwOnError();
  return subscription === null
    ? undefined
    : { polarSubscriptionId: subscription.polar_subscription_id ?? undefined };
}

async function _readOwnedWorkspace(
  options: ReaderOptions & Readonly<{ workspace: OwnedWorkspaceRow }>,
): Promise<OwnedWorkspaceFootprint> {
  const { supabaseAdminClient: client, userId, workspace } = options;
  const [otherMemberCount, resourceCounts, fileLists, subscription] =
    await Promise.all([
      _countRows(
        client
          .from("workspace_memberships")
          .select("id", COUNT_ONLY)
          .eq("workspace_id", workspace.id)
          .neq("user_id", userId)
          .throwOnError(),
      ),
      _readResourceCounts({
        supabaseAdminClient: client,
        workspaceId: workspace.id,
      }),
      WorkspaceDeletion.listFiles({
        supabaseAdminClient: client,
        workspaceId: workspace.id,
      }),
      _readSubscription({
        supabaseAdminClient: client,
        workspaceId: workspace.id,
      }),
    ]);
  return {
    id: workspace.id,
    name: workspace.name,
    otherMemberCount,
    resourceCounts,
    storedFileCount: fileLists.reduce((total, fileList) => {
      return total + fileList.paths.length;
    }, 0),
    subscription,
  };
}

function _readOwnedWorkspaceRows(
  options: ReaderOptions,
): Promise<OwnedWorkspaceRow[]> {
  return readAllRows((fromRow, toRow) => {
    return options.supabaseAdminClient
      .from("workspaces")
      .select("id, name")
      .eq("owner_id", options.userId)
      .order("id")
      .range(fromRow, toRow)
      .throwOnError();
  });
}

function _countAnalyticsEvents(options: ReaderOptions): Promise<number> {
  return _countRows(
    options.supabaseAdminClient
      .from("usage_analytics_events")
      .select("id", COUNT_ONLY)
      .eq("user_id", options.userId)
      .throwOnError(),
  );
}

async function _readWorkspaceNames(
  options: Readonly<{
    supabaseAdminClient: AvaSupabaseDBClient;
    workspaceIds: readonly string[];
  }>,
): Promise<Record<string, string>> {
  if (options.workspaceIds.length === 0) {
    return {};
  }
  const workspaces = await readAllRows((fromRow, toRow) => {
    return options.supabaseAdminClient
      .from("workspaces")
      .select("id, name")
      .in("id", [...options.workspaceIds])
      .order("id")
      .range(fromRow, toRow)
      .throwOnError();
  });
  return makeObject(workspaces, { key: "id", valueKey: "name" });
}

/** Ids of every invite addressed to the email, matched case-insensitively. */
async function _readEmailInviteIds(
  options: Readonly<{
    supabaseAdminClient: AvaSupabaseDBClient;
    email: string | undefined;
  }>,
): Promise<string[]> {
  const { supabaseAdminClient: client, email } = options;
  if (email === undefined) {
    return [];
  }
  // ilike reads _ and % in an address as wildcards, so it can match other
  // addresses too. The exact comparison below drops them.
  const invites = await readAllRows((fromRow, toRow) => {
    return client
      .from("workspace_invites")
      .select("id, email")
      .ilike("email", email)
      .order("id")
      .range(fromRow, toRow)
      .throwOnError();
  });
  return invites
    .filter((invite) => {
      return invite.email.toLowerCase() === email.toLowerCase();
    })
    .map(prop("id"));
}

async function _read(options: ReaderOptions): Promise<UserFootprint> {
  const { supabaseAdminClient: client } = options;
  const [user, ownedRows] = await Promise.all([
    _readUser(options),
    _readOwnedWorkspaceRows(options),
  ]);
  const ownedWorkspaceIds = new Set(ownedRows.map(prop("id")));
  const [
    ownedWorkspaces,
    otherWorkspaceFacts,
    emailInviteIds,
    analyticsEventCount,
  ] = await Promise.all([
    Promise.all(
      ownedRows.map((workspace) => {
        return _readOwnedWorkspace({ ...options, workspace });
      }),
    ),
    OtherWorkspaceFactsReader.read({ ...options, ownedWorkspaceIds }),
    _readEmailInviteIds({ supabaseAdminClient: client, email: user.email }),
    _countAnalyticsEvents(options),
  ]);
  const workspaceNamesById = await _readWorkspaceNames({
    supabaseAdminClient: client,
    workspaceIds:
      OtherWorkspaceFactsReader.getBlockingWorkspaceIds(otherWorkspaceFacts),
  });
  return {
    user,
    ownedWorkspaces,
    workspaceNamesById,
    emailInviteIds,
    analyticsEventCount,
    ...otherWorkspaceFacts,
  };
}

async function _getUserIdFromTarget(
  options: Readonly<{
    supabaseAdminClient: AvaSupabaseDBClient;
    target: UserDeleteTarget;
  }>,
): Promise<string | undefined> {
  const { supabaseAdminClient: client, target } = options;
  if (target.kind === "email") {
    const { data: userId } = await client
      .rpc("util__get_user_id_by_email", { p_email: target.email })
      .throwOnError();
    // Typed as a string, but the function returns null for an unknown email.
    return userId ?? undefined;
  }
  const { data, error } = await client.auth.admin.getUserById(target.id);
  if (error === null) {
    return data.user.id;
  }
  if (error.status === 404) {
    return undefined;
  }
  throw new Error(`Looking up user ${target.id} failed: ${error.message}`);
}

/**
 * Reads, through the service-role API, everything `ava user delete` needs to
 * plan a deletion. It changes nothing.
 */
export const UserFootprintReader = {
  /** The auth user id for an email or id, or undefined when there is none. */
  getUserIdFromTarget: _getUserIdFromTarget,

  /** Everything the user's deletion would remove, clear, or be blocked by. */
  read: _read,
};
