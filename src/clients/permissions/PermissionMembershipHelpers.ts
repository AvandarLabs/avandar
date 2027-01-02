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

/** The role group that a member has, and the rights that it gives now. */
export type StoredMemberRole = {
  roleGroupId: string | null;
  roleMatrix: UserAppRolesMatrix;
};

/**
 * Reads a person's stored role group and rights in one workspace, for example
 * to show them or to check a save. Undefined when the person is not a member,
 * or when the signed-in person left and can no longer see who is.
 */
export async function getStoredMemberRole({
  dbClient,
  workspaceId,
  userId,
}: Readonly<{
  dbClient: AvaSupabaseDBClient;
  workspaceId: Workspace.Id;
  userId: User.Id;
}>): Promise<StoredMemberRole | undefined> {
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
  return membership
    ? {
        roleGroupId: membership.role_group_id,
        roleMatrix: Permissions.RolesMatrix.rowsToUserAppRolesMatrix(
          membership.role_groups?.role_group_app_roles ?? [],
        ),
      }
    : undefined;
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
export async function getMemberUserGroupIds(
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

/** What a person can reach in one workspace, as the database holds it. */
export type StoredMemberAccess = {
  /** Undefined when the person is not a member. */
  role: StoredMemberRole | undefined;
  userGroupIds: readonly string[];
};

/**
 * Reads the role and the user groups that a person has in one workspace, for
 * example to compare them with what someone chose in a form.
 */
export async function getStoredMemberAccess(
  member: Parameters<typeof getStoredMemberRole>[0],
): Promise<StoredMemberAccess> {
  const [role, userGroupIds] = await Promise.all([
    getStoredMemberRole(member),
    getMemberUserGroupIds(member),
  ]);
  return { role, userGroupIds };
}

/**
 * Whether the database answered with this error code, for example to tell a
 * row that is already stored from a failed request.
 */
export function hasDatabaseErrorCode(error: unknown, code: string): boolean {
  return error instanceof Error && "code" in error && error.code === code;
}

/** Adds a member to each of these user groups. */
async function _addUserGroupMemberships({
  dbClient,
  userId,
  userGroupIds,
}: Readonly<{
  dbClient: AvaSupabaseDBClient;
  userId: User.Id;
  userGroupIds: readonly string[];
}>): Promise<void> {
  // One request per group, so that a group the member already got from someone
  // else does not stop the others from being added.
  const results = await Promise.allSettled(
    userGroupIds.map(async (userGroupId) => {
      await dbClient
        .from("user_group_memberships")
        .insert({ user_group_id: userGroupId, user_id: userId })
        .throwOnError();
    }),
  );
  results.forEach((result) => {
    if (
      result.status === "rejected" &&
      !hasDatabaseErrorCode(result.reason, UNIQUE_VIOLATION_CODE)
    ) {
      throw result.reason;
    }
  });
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
  const storedGroupIds = await getMemberUserGroupIds({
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
  await _addUserGroupMemberships({
    dbClient,
    userId,
    userGroupIds: addedGroupIds,
  });
}

/**
 * Reads a member's access after `saveMemberWorkspaceRoles` wrote to it, even if
 * a write failed. Clears the groups of a person who was removed meanwhile.
 */
export async function getMemberAccessAfterSave(
  member: Parameters<typeof getStoredMemberAccess>[0],
): Promise<StoredMemberAccess> {
  const saved = await getStoredMemberAccess(member);
  if (!saved.role) {
    // The database clears the groups of a person who is removed. Clear those
    // that this save added after that, or a new invitation would revive them.
    await saveUserGroupMemberships({ ...member, userGroupIds: [] });
  }
  return saved;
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
