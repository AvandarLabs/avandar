import { Permissions } from "$/models/Permissions/Permissions";
import { createRoleGroupWithMatrixFromRow } from "./createRoleGroupWithMatrixFromRow";
import {
  getRoleGroupIdFromMatrix,
  saveUserGroupMemberships,
} from "./PermissionMembershipHelpers";
import { WorkspaceMembershipNotFoundError } from "./WorkspaceMembershipNotFoundError";
import type {
  RoleLevel,
  UserAppRolesMatrix,
} from "$/models/Permissions/Permissions";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { RoleGroupWithMatrix } from "./createRoleGroupWithMatrixFromRow";
import type { ResourceType, UserGroupRow } from "./PermissionsClient.types";
import type { ILogger } from "@avandar/logger";

/** Shared dependencies passed to PermissionsClient operations. */
export type PermissionsOpDeps = {
  dbClient: AvaSupabaseDBClient;
  baseLogger: ILogger;
};

/** Loads role groups and their per-app matrices for a workspace. */
export async function getRoleGroupsWithMatrices(
  { dbClient, baseLogger }: PermissionsOpDeps,
  { workspaceId }: { workspaceId: Workspace.Id },
): Promise<RoleGroupWithMatrix[]> {
  const logger = baseLogger.appendName("getRoleGroupsWithMatrices");
  logger.log("fetch role groups", { workspaceId });
  const { data } = await dbClient
    .from("role_groups")
    .select(
      `
      id,
      workspace_id,
      name,
      is_builtin,
      role_group_app_roles ( app, role )
    `,
    )
    .eq("workspace_id", workspaceId)
    .order("is_builtin", { ascending: false })
    .order("name")
    .throwOnError();
  return (data ?? []).map(createRoleGroupWithMatrixFromRow);
}

/**
 * Reads a member's stored role group. Throws a
 * `WorkspaceMembershipNotFoundError` when the person is not a member.
 */
async function _getStoredMemberRole({
  dbClient,
  workspaceId,
  userId,
}: Readonly<{
  dbClient: AvaSupabaseDBClient;
  workspaceId: Workspace.Id;
  userId: User.Id;
}>): Promise<{
  roleGroupId: string | null;
  roleMatrix: UserAppRolesMatrix;
}> {
  const { data: membership } = await dbClient
    .from("workspace_memberships")
    .select(
      `
      role_group_id,
      role_groups (
        role_group_app_roles ( app, role )
      )
    `,
    )
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle()
    .throwOnError();
  if (!membership) {
    throw new WorkspaceMembershipNotFoundError();
  }
  const appRolesList = membership.role_groups?.role_group_app_roles ?? [];
  return {
    roleGroupId: membership.role_group_id,
    roleMatrix: Permissions.RolesMatrix.rowsToUserAppRolesMatrix(
      appRolesList.map((row) => {
        return { app: row.app, role: row.role };
      }),
    ),
  };
}

/** Loads per-app roles for any workspace member (settings-admin UI). */
export async function getMemberAppRoles(
  { dbClient, baseLogger }: PermissionsOpDeps,
  {
    workspaceId,
    userId,
  }: { workspaceId: Workspace.Id; userId: User.Id | undefined },
): Promise<UserAppRolesMatrix> {
  const logger = baseLogger.appendName("getMemberAppRoles");
  logger.log("fetch member app roles", { workspaceId, userId });
  if (userId === undefined) {
    throw new Error("getMemberAppRoles requires a user id.");
  }
  const { roleMatrix } = await _getStoredMemberRole({
    dbClient,
    workspaceId,
    userId,
  });
  return roleMatrix;
}

/** Resolves the signed-in user's effective role on a resource. */
export async function getResourceEffectiveRole(
  { dbClient, baseLogger }: PermissionsOpDeps,
  {
    resourceType,
    resourceId,
  }: { resourceType: ResourceType; resourceId: string },
): Promise<RoleLevel | null> {
  const logger = baseLogger.appendName("getResourceEffectiveRole");
  logger.log("fetch resource effective role", { resourceType, resourceId });
  const { data: role, error } = await dbClient.rpc(
    "util__resource_effective_role",
    { p_resource_type: resourceType, p_resource_id: resourceId },
  );
  if (error) {
    throw new Error(error.message);
  }
  return role;
}

type SaveMemberWorkspaceRolesParams = {
  workspaceId: Workspace.Id;
  membershipId: string;
  userId: User.Id;
  targetMatrix: UserAppRolesMatrix;
  userGroupIds: readonly string[];
};

/**
 * Saves a member's role and user groups, writing only what changed. An entry
 * that stays the same keeps its stored time, which says since when the member
 * has had that access. Writes nothing and throws a
 * `WorkspaceMembershipNotFoundError` when the person is not a member.
 */
export async function saveMemberWorkspaceRoles(
  { dbClient, baseLogger }: PermissionsOpDeps,
  params: SaveMemberWorkspaceRolesParams,
): Promise<void> {
  const logger = baseLogger.appendName("saveMemberWorkspaceRoles");
  logger.log("save member roles", {
    membershipId: params.membershipId,
    userId: params.userId,
  });
  const storedRole = await _getStoredMemberRole({
    dbClient,
    workspaceId: params.workspaceId,
    userId: params.userId,
  });
  const storedGroupId = storedRole.roleGroupId;
  // Several role groups can hold equal rights. A member stays in their own.
  const isStoredRoleKept =
    storedGroupId !== null &&
    Permissions.RolesMatrix.areRoleMatricesEqual(
      storedRole.roleMatrix,
      params.targetMatrix,
    );
  const roleGroupId = isStoredRoleKept
    ? storedGroupId
    : await getRoleGroupIdFromMatrix({
        dbClient,
        workspaceId: params.workspaceId,
        targetMatrix: params.targetMatrix,
        roleGroups: await getRoleGroupsWithMatrices(
          { dbClient, baseLogger },
          { workspaceId: params.workspaceId },
        ),
      });
  if (roleGroupId !== storedGroupId) {
    await dbClient
      .from("workspace_memberships")
      .update({ role_group_id: roleGroupId })
      .eq("id", params.membershipId)
      .eq("workspace_id", params.workspaceId)
      .throwOnError();
  }
  await saveUserGroupMemberships({
    dbClient,
    workspaceId: params.workspaceId,
    userId: params.userId,
    userGroupIds: params.userGroupIds,
  });
}

async function _insertRoleGroupAppRoles({
  dbClient,
  roleGroupId,
  roleMatrix,
}: {
  dbClient: AvaSupabaseDBClient;
  roleGroupId: string;
  roleMatrix: UserAppRolesMatrix;
}): Promise<void> {
  const rows = Permissions.RolesMatrix.userAppRolesMatrixToRows(roleMatrix);
  if (rows.length === 0) {
    return;
  }
  await dbClient
    .from("role_group_app_roles")
    .insert(
      rows.map((row) => {
        return { role_group_id: roleGroupId, app: row.app, role: row.role };
      }),
    )
    .throwOnError();
}

/** Creates a custom role group with a full per-app matrix. */
export async function createCustomRoleGroup(
  { dbClient, baseLogger }: PermissionsOpDeps,
  params: {
    workspaceId: Workspace.Id;
    name: string;
    roleMatrix: UserAppRolesMatrix;
  },
): Promise<RoleGroupWithMatrix> {
  const logger = baseLogger.appendName("createCustomRoleGroup");
  logger.log("create role group", {
    workspaceId: params.workspaceId,
    name: params.name,
  });
  const { data: roleGroup } = await dbClient
    .from("role_groups")
    .insert({
      workspace_id: params.workspaceId,
      name: params.name,
      is_builtin: false,
    })
    .select("id, workspace_id, name, is_builtin")
    .single()
    .throwOnError();
  await _insertRoleGroupAppRoles({
    dbClient,
    roleGroupId: roleGroup.id,
    roleMatrix: params.roleMatrix,
  });
  return {
    id: roleGroup.id,
    workspaceId: roleGroup.workspace_id as Workspace.Id,
    name: roleGroup.name,
    isBuiltin: roleGroup.is_builtin,
    roleMatrix: params.roleMatrix,
  };
}

/** Replaces name and matrix rows for a non-built-in role group. */
export async function updateCustomRoleGroup(
  { dbClient, baseLogger }: PermissionsOpDeps,
  params: {
    workspaceId: Workspace.Id;
    roleGroupId: string;
    name: string;
    roleMatrix: UserAppRolesMatrix;
  },
): Promise<void> {
  const logger = baseLogger.appendName("updateCustomRoleGroup");
  logger.log("update role group", { roleGroupId: params.roleGroupId });
  const { data: rg } = await dbClient
    .from("role_groups")
    .select("id, is_builtin")
    .eq("id", params.roleGroupId)
    .eq("workspace_id", params.workspaceId)
    .single()
    .throwOnError();
  if (rg.is_builtin) {
    throw new Error("Built-in role groups cannot be edited.");
  }
  await dbClient
    .from("role_groups")
    .update({ name: params.name })
    .eq("id", params.roleGroupId)
    .throwOnError();
  await dbClient
    .from("role_group_app_roles")
    .delete()
    .eq("role_group_id", params.roleGroupId)
    .throwOnError();
  await _insertRoleGroupAppRoles({
    dbClient,
    roleGroupId: params.roleGroupId,
    roleMatrix: params.roleMatrix,
  });
}

/** Creates or updates a user-group tag. */
export async function saveUserGroup(
  { dbClient, baseLogger }: PermissionsOpDeps,
  {
    workspaceId,
    userGroupId,
    name,
    color,
  }: {
    workspaceId: Workspace.Id;
    userGroupId?: string;
    name: string;
    color: string;
  },
): Promise<UserGroupRow> {
  const logger = baseLogger.appendName("saveUserGroup");
  logger.log("save user group", { userGroupId, name });
  const { data } = userGroupId
    ? await dbClient
        .from("user_groups")
        .update({ name, color })
        .eq("id", userGroupId)
        .eq("workspace_id", workspaceId)
        .select("id, workspace_id, name, color")
        .single()
        .throwOnError()
    : await dbClient
        .from("user_groups")
        .insert({ workspace_id: workspaceId, name, color })
        .select("id, workspace_id, name, color")
        .single()
        .throwOnError();
  return {
    id: data.id,
    workspaceId: data.workspace_id as Workspace.Id,
    name: data.name,
    color: data.color,
  };
}

/** Deletes a user-group tag. */
export async function deleteUserGroup(
  { dbClient, baseLogger }: PermissionsOpDeps,
  {
    workspaceId,
    userGroupId,
  }: { workspaceId: Workspace.Id; userGroupId: string },
): Promise<void> {
  const logger = baseLogger.appendName("deleteUserGroup");
  logger.log("delete user group", { userGroupId });
  await dbClient
    .from("user_groups")
    .delete()
    .eq("id", userGroupId)
    .eq("workspace_id", workspaceId)
    .throwOnError();
}
