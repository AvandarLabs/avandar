import { awaitSupabaseReadResponse } from "@avandar/clients";
import { isDefined, prop } from "@avandar/utils";
import { SubscriptionParsers } from "$/models/Subscription/SubscriptionParsers";
import { WorkspaceParsers } from "$/models/Workspace/WorkspaceParsers";
import { createRdbCrudClient } from "$/RdbCrudClient/createRdbCrudClient";
import { createServerApiClient } from "$/ServerApiClient";
import { APIClient } from "@/clients/APIClient";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { UserProfileDBReadToModelReadSchema } from "@/clients/UserClient";
import { createUsableServiceClient } from "@/utils/createUsableServiceClient";
import type { UserId } from "$/models/User/User.types";
import type { WorkspaceMemberProfile } from "$/models/User/UserProfile.types";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { ILogger } from "@avandar/logger";

// Platform-aware server API client; lazy-readable from any mutation/query.
const serverApi = createServerApiClient();

type WorkspaceQueryDeps = {
  clientLogger: ILogger;
  dbClient: AvaSupabaseDBClient;
  parsers: typeof WorkspaceParsers;
};

type UserGroupTag = { id: string; name: string; color: string };

async function _getWorkspacesOfCurrentUser({
  clientLogger,
  dbClient,
  parsers,
}: WorkspaceQueryDeps): Promise<Workspace.WithSubscription[]> {
  const logger = clientLogger.appendName("getWorkspacesOfCurrentUser");
  logger.log("Calling getWorkspacesOfCurrentUser");

  const session = await AuthClient.getCurrentSession();
  if (!session?.user) {
    logger.error("Could not get workspaces of an unauthenticated user.");
    return [];
  }

  // Every location read is authorized against this list, and a refusal is told
  // apart from another failure by the HTTP status `throwOnError` would drop.
  const memberships = await awaitSupabaseReadResponse(
    dbClient
      .from("workspace_memberships")
      .select(`workspace:workspaces (*, subscription:subscriptions (*))`)
      .eq("user_id", session.user.id)
      .order("created_at", { ascending: false }),
  );

  const workspaces = memberships.map(prop("workspace"));
  logger.log("Found user workspaces", workspaces);

  return workspaces.map((workspace) => {
    const workspaceModel = parsers.fromDBReadToModelRead(workspace);
    return {
      ...workspaceModel,
      subscription: workspace.subscription
        ? SubscriptionParsers.fromDBReadToModelRead(workspace.subscription)
        : undefined,
    };
  });
}

function _groupTagsByUserId(
  tagMemberships: ReadonlyArray<{ user_id: string; user_groups: unknown }>,
): Map<string, UserGroupTag[]> {
  const tagsByUserId = new Map<string, UserGroupTag[]>();
  tagMemberships.forEach((row) => {
    const ug = row.user_groups as UserGroupTag;
    const list = tagsByUserId.get(row.user_id) ?? [];
    list.push({ id: ug.id, name: ug.name, color: ug.color });
    tagsByUserId.set(row.user_id, list);
  });
  return tagsByUserId;
}

function _mapMembershipToProfile({
  membership,
  sessionUser,
  tagsByUserId,
}: {
  membership: {
    user_id: string;
    user_profile: ({ user_id: string } & Record<string, unknown>) | null;
    role_groups: { id: string; name: string; is_builtin: boolean } | null;
  };
  sessionUser: { id: string; email?: string };
  tagsByUserId: ReadonlyMap<string, UserGroupTag[]>;
}): WorkspaceMemberProfile | undefined {
  if (!membership.user_profile) {
    return undefined;
  }
  const rowEmail =
    membership.user_profile.user_id === sessionUser.id
      ? (sessionUser.email ?? "")
      : "";
  const profile = UserProfileDBReadToModelReadSchema.parse({
    ...membership.user_profile,
    email: rowEmail,
  });
  const roleGroup = membership.role_groups;
  return {
    ...profile,
    roleGroupId: roleGroup?.id ?? null,
    roleGroupName: roleGroup?.name ?? null,
    roleGroupIsBuiltin: roleGroup?.is_builtin ?? null,
    tags: tagsByUserId.get(membership.user_id) ?? [],
  };
}

async function _getUsersForWorkspace({
  clientLogger,
  dbClient,
  workspaceId,
}: Pick<WorkspaceQueryDeps, "clientLogger" | "dbClient"> & {
  workspaceId: Workspace.Id;
}): Promise<WorkspaceMemberProfile[]> {
  const logger = clientLogger.appendName("getUsersForWorkspace");
  logger.log("Fetching all users for workspace", { workspaceId });

  const session = await AuthClient.getCurrentSession();
  if (!session?.user) {
    throw new Error("User not found.");
  }

  const [{ data: memberships }, { data: tagMemberships }] = await Promise.all([
    dbClient
      .from("workspace_memberships")
      .select(
        `
        *,
        user_profile:user_profiles (*),
        role_groups (
          id, name, is_builtin,
          role_group_app_roles ( app, role )
        )
      `,
      )
      .eq("workspace_id", workspaceId)
      .throwOnError(),
    dbClient
      .from("user_group_memberships")
      .select(`user_id, user_groups!inner ( id, name, color, workspace_id )`)
      .eq("user_groups.workspace_id", workspaceId)
      .throwOnError(),
  ]);

  const tagsByUserId = _groupTagsByUserId(tagMemberships ?? []);
  return (memberships ?? [])
    .map((membership) => {
      return _mapMembershipToProfile({
        membership,
        sessionUser: session.user,
        tagsByUserId,
      });
    })
    .filter(isDefined);
}

async function _isWorkspaceSlugAvailable({
  clientLogger,
  options,
}: {
  clientLogger: ILogger;
  options: { workspaceSlug: string };
}): Promise<boolean> {
  const logger = clientLogger.appendName("isWorkspaceSlugAvailable");
  logger.log("Checking if workspace slug is available", {
    workspaceSlug: options.workspaceSlug,
  });
  // Keep this a database RPC, not an edge function: the check runs
  // as the user types and must not wait on an edge worker to boot.
  return await serverApi.rpc<boolean>("rpc_workspaces__is_slug_available", {
    p_workspace_slug: options.workspaceSlug,
  });
}

async function _createWorkspaceWithOwner({
  clientLogger,
  parsers,
  params,
}: Pick<WorkspaceQueryDeps, "clientLogger" | "parsers"> & {
  params: {
    workspaceName: string;
    workspaceSlug: string;
    ownerName: string;
    ownerDisplayName: string;
  };
}): Promise<Workspace.T> {
  const logger = clientLogger.appendName("createWorkspaceWithOwner");
  logger.log("Creating workspace with owner", params);
  const workspace = await serverApi.rpc<
    Parameters<typeof parsers.fromDBReadToModelRead>[0]
  >("rpc_workspaces__create_with_owner", {
    p_workspace_name: params.workspaceName,
    p_workspace_slug: params.workspaceSlug,
    p_full_name: params.ownerName,
    p_display_name: params.ownerDisplayName,
  });
  logger.log("Successfully created workspace", workspace);
  return parsers.fromDBReadToModelRead(workspace);
}

async function _removeWorkspaceMember({
  clientLogger,
  dbClient,
  params,
}: Pick<WorkspaceQueryDeps, "clientLogger" | "dbClient"> & {
  params: { workspaceId: Workspace.Id; userId: UserId };
}): Promise<void> {
  const logger = clientLogger.appendName("removeMember");
  logger.log("Removing member from workspace", params);
  const { workspaceId, userId } = params;
  await dbClient
    .from("workspace_memberships")
    .delete()
    .match({ workspace_id: workspaceId, user_id: userId })
    .throwOnError();
  await dbClient
    .from("workspace_invites")
    .delete()
    .match({ workspace_id: workspaceId, user_id: userId })
    .throwOnError();
  logger.log("Successfully removed member from workspace");
}

/** Client for workspace CRUD, member listing, and slug checks. */
export const WorkspaceClient = createUsableServiceClient(
  createRdbCrudClient({
    modelName: "Workspace",
    tableName: "workspaces",
    dbTablePrimaryKey: "id",
    parsers: WorkspaceParsers,
    queries: (deps) => {
      return {
        getWorkspacesOfCurrentUser: () => {
          return _getWorkspacesOfCurrentUser(deps);
        },
        getUsersForWorkspace: (params: {
          workspaceId: Workspace.Id;
          /** Only keeps the lists that different sessions read apart. */
          sessionGeneration?: number;
        }) => {
          return _getUsersForWorkspace({ ...deps, ...params });
        },
      };
    },
    mutations: (deps) => {
      return {
        isWorkspaceSlugAvailable: (options: { workspaceSlug: string }) => {
          return _isWorkspaceSlugAvailable({
            clientLogger: deps.clientLogger,
            options,
          });
        },
        createWorkspaceWithOwner: (params: {
          workspaceName: string;
          workspaceSlug: string;
          ownerName: string;
          ownerDisplayName: string;
        }) => {
          return _createWorkspaceWithOwner({ ...deps, params });
        },
        removeMember: (params: {
          workspaceId: Workspace.Id;
          userId: UserId;
        }) => {
          return _removeWorkspaceMember({ ...deps, params });
        },
        deleteWorkspace: async (params: {
          workspaceId: Workspace.Id;
        }): Promise<{ deleted: true }> => {
          deps.clientLogger
            .appendName("deleteWorkspace")
            .log("Deleting workspace", params);
          return await APIClient.post({
            route: "workspaces/:workspaceId/delete",
            pathParams: { workspaceId: params.workspaceId },
          });
        },
      };
    },
  }),
  {
    queryFns: ["getWorkspacesOfCurrentUser", "getUsersForWorkspace"],
    mutationFns: [
      "isWorkspaceSlugAvailable",
      "createWorkspaceWithOwner",
      "removeMember",
      "deleteWorkspace",
    ],
  },
);
