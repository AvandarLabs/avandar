import { Permissions } from "$/models/Permissions/Permissions";
import type { UserAppRolesMatrix } from "$/models/Permissions/Permissions.types";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { RoleGroupWithMatrix } from "./createRoleGroupWithMatrixFromRow";
import type { UserGroupRow } from "./PermissionsClient";
import type { ILogger } from "@avandar/logger";

/** What Postgres answers when a row would repeat one that must be unique. */
const UNIQUE_VIOLATION_CODE = "23505";

/** Creates an ad-hoc role group for the member role matrix. */
async function _createRoleGroup({
  dbClient,
  workspaceId,
  targetMatrix,
}: Readonly<{
  dbClient: AvaSupabaseDBClient;
  workspaceId: Workspace.Id;
  targetMatrix: UserAppRolesMatrix;
}>): Promise<string> {
  const roleGroupName = await Permissions.buildInitialCustomRoleGroupName({
    db: dbClient,
    workspaceId,
  });
  const { data: created } = await dbClient
    .from("role_groups")
    .insert({
      workspace_id: workspaceId,
      name: roleGroupName,
      is_builtin: false,
    })
    .select("id")
    .single()
    .throwOnError();
  const resolvedGroupId = created.id;
  const rows = Permissions.RolesMatrix.userAppRolesMatrixToRows(targetMatrix);
  if (rows.length > 0) {
    await dbClient
      .from("role_group_app_roles")
      .insert(
        rows.map((row) => {
          return {
            role_group_id: resolvedGroupId,
            app: row.app,
            role: row.role,
          };
        }),
      )
      .throwOnError();
  }
  return resolvedGroupId;
}

/**
 * Gets the ID of the role group that gives exactly these rights, creating an
 * ad-hoc group when there is none. Pass the role groups as they are stored now:
 * an old list can name a group that gives other rights today.
 */
export async function getRoleGroupIdFromMatrix({
  dbClient,
  workspaceId,
  targetMatrix,
  roleGroups,
}: Readonly<{
  dbClient: AvaSupabaseDBClient;
  workspaceId: Workspace.Id;
  targetMatrix: UserAppRolesMatrix;
  roleGroups: readonly RoleGroupWithMatrix[];
}>): Promise<string> {
  const matchingGroup = roleGroups.find((group) => {
    return Permissions.RolesMatrix.areRoleMatricesEqual(
      group.roleMatrix,
      targetMatrix,
    );
  });
  return matchingGroup
    ? matchingGroup.id
    : _createRoleGroup({ dbClient, workspaceId, targetMatrix });
}

type UserGroupMembership = {
  user_id: string;
  user_groups: { id: string; name: string; color: string };
};

/**
 * Loads which people are in which user groups of one workspace, for example to
 * show the groups of every member. Pass `userId` to get one person's groups.
 * Groups of other workspaces are left out.
 */
export async function getUserGroupMembershipsFromWorkspace({
  dbClient,
  workspaceId,
  userId,
}: Readonly<{
  dbClient: AvaSupabaseDBClient;
  workspaceId: Workspace.Id;
  userId?: User.Id;
}>): Promise<UserGroupMembership[]> {
  const memberships = dbClient
    .from("user_group_memberships")
    .select(`user_id, user_groups!inner ( id, name, color, workspace_id )`)
    .eq("user_groups.workspace_id", workspaceId);
  const { data } = await (
    userId ? memberships.eq("user_id", userId) : memberships
  ).throwOnError();
  return data ?? [];
}

/** Reads the IDs of the groups that a member has in one workspace. */
async function _getUserGroupIdsOfMember(
  options: Readonly<{
    dbClient: AvaSupabaseDBClient;
    workspaceId: Workspace.Id;
    userId: User.Id;
  }>,
): Promise<string[]> {
  const memberships = await getUserGroupMembershipsFromWorkspace(options);
  return memberships.map((membership) => {
    return membership.user_groups.id;
  });
}

/** Whether the database refused a row because an equal one is stored. */
function _isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Error &&
    "code" in error &&
    error.code === UNIQUE_VIOLATION_CODE
  );
}

/**
 * Gives a member exactly these user groups within one workspace. A group they
 * already have keeps its stored entry, because the time of that entry says
 * since when the member has had the group's access. That includes a group that
 * someone else gives them during this save.
 */
export async function saveUserGroupMemberships({
  dbClient,
  workspaceId,
  userId,
  userGroupIds,
}: Readonly<{
  dbClient: AvaSupabaseDBClient;
  workspaceId: Workspace.Id;
  userId: User.Id;
  userGroupIds: readonly string[];
}>): Promise<void> {
  const storedGroupIds = await _getUserGroupIdsOfMember({
    dbClient,
    workspaceId,
    userId,
  });
  const removedGroupIds = storedGroupIds.filter((id) => {
    return !userGroupIds.includes(id);
  });
  const addedGroupIds = userGroupIds.filter((id) => {
    return !storedGroupIds.includes(id);
  });
  if (removedGroupIds.length > 0) {
    await dbClient
      .from("user_group_memberships")
      .delete()
      .eq("user_id", userId)
      .in("user_group_id", removedGroupIds)
      .throwOnError();
  }
  // One request per group, so that a group the member already got from someone
  // else does not stop the others from being added.
  const results = await Promise.allSettled(
    addedGroupIds.map(async (userGroupId) => {
      await dbClient
        .from("user_group_memberships")
        .insert({ user_group_id: userGroupId, user_id: userId })
        .throwOnError();
    }),
  );
  results.forEach((result) => {
    if (result.status === "rejected" && !_isUniqueViolation(result.reason)) {
      throw result.reason;
    }
  });
}

/** Loads the user-group labels and colors available in a workspace. */
export async function getUserGroupsFromWorkspace({
  dbClient,
  baseLogger,
  workspaceId,
}: Readonly<{
  dbClient: AvaSupabaseDBClient;
  baseLogger: ILogger;
  workspaceId: Workspace.Id;
}>): Promise<UserGroupRow[]> {
  const logger = baseLogger.appendName("getUserGroups");
  logger.log("fetch user groups", { workspaceId });
  const { data } = await dbClient
    .from("user_groups")
    .select("id, workspace_id, name, color")
    .eq("workspace_id", workspaceId)
    .order("name")
    .throwOnError();
  return (data ?? []).map((row) => {
    return {
      id: row.id,
      workspaceId: row.workspace_id as Workspace.Id,
      name: row.name,
      color: row.color,
    };
  });
}

/**
 * Deletes a custom role group while preserving built-in groups. Its inputs are
 * the database client, base logger, workspace, and role group ID.
 */
export async function deleteCustomRoleGroup({
  dbClient,
  baseLogger,
  workspaceId,
  roleGroupId,
}: Readonly<{
  dbClient: AvaSupabaseDBClient;
  baseLogger: ILogger;
  workspaceId: Workspace.Id;
  roleGroupId: string;
}>): Promise<void> {
  const logger = baseLogger.appendName("deleteCustomRoleGroup");
  logger.log("delete role group", { roleGroupId });
  const { data: rg } = await dbClient
    .from("role_groups")
    .select("id, is_builtin")
    .eq("id", roleGroupId)
    .eq("workspace_id", workspaceId)
    .single()
    .throwOnError();
  if (rg.is_builtin) {
    throw new Error("Built-in role groups cannot be deleted.");
  }
  await dbClient
    .from("role_groups")
    .delete()
    .eq("id", roleGroupId)
    .throwOnError();
}
