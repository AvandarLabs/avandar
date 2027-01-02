import { Permissions } from "$/models/Permissions/Permissions";
import { createRoleGroupWithMatrixFromRow } from "./createRoleGroupWithMatrixFromRow";
import { MemberAccessConflictError } from "./MemberAccessConflictError";
import { MemberAccessPermissionError } from "./MemberAccessPermissionError";
import {
  getMemberAccessAfterSave,
  getRoleGroupIdFromMatrix,
  getStoredMemberAccess,
  getStoredMemberRole,
  hasDatabaseErrorCode,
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
import type {
  StoredMemberAccess,
  StoredMemberRole,
} from "./PermissionMembershipHelpers";
import type { ResourceType, UserGroupRow } from "./PermissionsClient.types";
import type { ILogger } from "@avandar/logger";

/** What Postgres answers when row-level security refuses a new value. */
const PERMISSION_DENIED_CODE = "42501";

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
  const role = await getStoredMemberRole({ dbClient, workspaceId, userId });
  if (!role) {
    throw new WorkspaceMembershipNotFoundError();
  }
  return role.roleMatrix;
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
  userId: User.Id;
  /** The signed-in person. */
  savedByUserId: User.Id | undefined;
  targetMatrix: UserAppRolesMatrix;
  userGroupIds: readonly string[];
};

/** Whether a member has a role group, and it gives exactly these rights. */
function _isRoleAsChosen({
  role,
  targetMatrix,
}: Readonly<{
  role: StoredMemberRole | undefined;
  targetMatrix: UserAppRolesMatrix;
}>): boolean {
  return (
    role !== undefined &&
    role.roleGroupId !== undefined &&
    Permissions.RolesMatrix.areRoleMatricesEqual(role.roleMatrix, targetMatrix)
  );
}

/** Whether the stored access is exactly the access that was chosen. */
function _isAccessAsChosen({
  stored,
  chosen: { targetMatrix, userGroupIds },
}: Readonly<{
  stored: StoredMemberAccess;
  chosen: SaveMemberWorkspaceRolesParams;
}>): boolean {
  return (
    _isRoleAsChosen({ role: stored.role, targetMatrix }) &&
    stored.userGroupIds.length === userGroupIds.length &&
    userGroupIds.every((id) => {
      return stored.userGroupIds.includes(id);
    })
  );
}

/** Writes the groups and role of a member that differ from the stored ones. */
async function _writeMemberAccess({
  deps,
  params,
}: Readonly<{
  deps: PermissionsOpDeps;
  params: SaveMemberWorkspaceRolesParams & { storedRole: StoredMemberRole };
}>): Promise<void> {
  const { dbClient } = deps;
  const { workspaceId, userId, targetMatrix, userGroupIds } = params;
  // The role comes last, because people who lower their own role can no longer
  // change groups afterwards.
  await saveUserGroupMemberships({
    dbClient,
    workspaceId,
    userId,
    userGroupIds,
  });
  // Several role groups can hold equal rights. A member stays in their own.
  if (_isRoleAsChosen({ role: params.storedRole, targetMatrix })) {
    return;
  }
  const roleGroupId = await getRoleGroupIdFromMatrix({
    dbClient,
    workspaceId,
    targetMatrix,
    roleGroups: await getRoleGroupsWithMatrices(deps, { workspaceId }),
  });
  await dbClient
    .from("workspace_memberships")
    .update({ role_group_id: roleGroupId })
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .throwOnError();
}

/**
 * Saves a member's role and user groups, writing only what changed. An entry
 * that stays the same keeps its stored time, which says since when the member
 * has had that access.
 *
 * Writes nothing and throws a `MemberAccessPermissionError` when the person
 * saving is not a settings admin, or a `WorkspaceMembershipNotFoundError` when
 * the other person is not a member. After any other error, part of the chosen
 * access may be stored.
 */
export async function saveMemberWorkspaceRoles(
  deps: PermissionsOpDeps,
  params: SaveMemberWorkspaceRolesParams,
): Promise<void> {
  const { dbClient, baseLogger } = deps;
  const { workspaceId, userId, savedByUserId } = params;
  const logger = baseLogger.appendName("saveMemberWorkspaceRoles");
  logger.log("save member roles", { workspaceId, userId });
  if (savedByUserId === undefined) {
    throw new Error("saveMemberWorkspaceRoles requires a signed-in user.");
  }
  const member = { dbClient, workspaceId, userId };
  const [stored, savedByRole] = await Promise.all([
    getStoredMemberAccess(member),
    getStoredMemberRole({ dbClient, workspaceId, userId: savedByUserId }),
  ]);
  // Comes before the permission check for admins who lowered their own role
  // and, because the answer got lost, save again.
  if (_isAccessAsChosen({ stored, chosen: params })) {
    return;
  }
  // Comes before the membership check, because a person who left the workspace
  // sees no members in it.
  if (savedByRole?.roleMatrix.settings !== "admin") {
    throw new MemberAccessPermissionError();
  }
  if (!stored.role) {
    throw new WorkspaceMembershipNotFoundError();
  }
  try {
    await _writeMemberAccess({
      deps,
      params: { ...params, storedRole: stored.role },
    });
  } catch (error) {
    // Some groups may be stored already. The caller needs the error of the
    // write, so an error of this step only goes to the log.
    await getMemberAccessAfterSave(member).catch((cleanupError: unknown) => {
      logger.error(cleanupError, { workspaceId, userId });
    });
    // The person saving was an admin above, so a refusal means that their own
    // role, a chosen group, or the role group has changed since.
    throw hasDatabaseErrorCode(error, PERMISSION_DENIED_CODE)
      ? new MemberAccessConflictError({ cause: error })
      : error;
  }
  // Row-level security skips a row that the person saving may no longer change
  // without an error, so only a new read shows what was saved.
  const saved = await getMemberAccessAfterSave(member);
  if (!_isAccessAsChosen({ stored: saved, chosen: params })) {
    throw new MemberAccessConflictError();
  }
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
