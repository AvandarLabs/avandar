import { createServiceClient, withSupabaseClient } from "@avandar/clients";
import { withLogger } from "@avandar/logger";
import { withNewMembers } from "@avandar/modules";
import { withQueryHooks } from "@avandar/query-hooks";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import {
  deleteCustomRoleGroup,
  getMemberUserGroupIds,
  getUserGroupsFromWorkspace,
} from "./PermissionMembershipHelpers";
import {
  createCustomRoleGroup,
  deleteUserGroup,
  getMemberAppRoles,
  getResourceEffectiveRole,
  getRoleGroupsWithMatrices,
  saveMemberWorkspaceRoles,
  saveUserGroup,
  updateCustomRoleGroup,
} from "./PermissionsClientOperations";
import type { UserId } from "$/models/User/User.types";
import type { WorkspaceId } from "$/models/Workspace/Workspace.types";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { ResourceType } from "./PermissionsClient.types";
import type { PermissionsOpDeps } from "./PermissionsClientOperations";
import type { ILogger } from "@avandar/logger";

function _buildPermissionsQueries(deps: PermissionsOpDeps) {
  return {
    getRoleGroupsWithMatrices: (params: { workspaceId: WorkspaceId }) => {
      return getRoleGroupsWithMatrices(deps, params);
    },
    getMemberAppRoles: (params: {
      workspaceId: WorkspaceId;
      userId: UserId | undefined;
    }) => {
      return getMemberAppRoles(deps, params);
    },
    getMemberUserGroupIds: (params: {
      workspaceId: WorkspaceId;
      userId: UserId;
    }) => {
      return getMemberUserGroupIds({ dbClient: deps.dbClient, ...params });
    },
    getResourceEffectiveRole: (params: {
      resourceType: ResourceType;
      resourceId: string;
    }) => {
      return getResourceEffectiveRole(deps, params);
    },
    getUserGroups: (params: { workspaceId: WorkspaceId }) => {
      return getUserGroupsFromWorkspace({ ...deps, ...params });
    },
  };
}

function _buildPermissionsMutations(deps: PermissionsOpDeps) {
  return {
    saveMemberWorkspaceRoles: (
      params: Parameters<typeof saveMemberWorkspaceRoles>[1],
    ) => {
      return saveMemberWorkspaceRoles(deps, params);
    },
    createCustomRoleGroup: (
      params: Parameters<typeof createCustomRoleGroup>[1],
    ) => {
      return createCustomRoleGroup(deps, params);
    },
    updateCustomRoleGroup: (
      params: Parameters<typeof updateCustomRoleGroup>[1],
    ) => {
      return updateCustomRoleGroup(deps, params);
    },
    deleteCustomRoleGroup: (params: {
      workspaceId: WorkspaceId;
      roleGroupId: string;
    }) => {
      return deleteCustomRoleGroup({ ...deps, ...params });
    },
    saveUserGroup: (params: Parameters<typeof saveUserGroup>[1]) => {
      return saveUserGroup(deps, params);
    },
    deleteUserGroup: (params: Parameters<typeof deleteUserGroup>[1]) => {
      return deleteUserGroup(deps, params);
    },
  };
}

function _createPermissionsClient(supabaseClient: AvaSupabaseDBClient) {
  const baseClient = createServiceClient("PermissionsClient").mixin(
    withSupabaseClient(supabaseClient),
  );

  return withLogger(baseClient, (baseLogger: ILogger) => {
    const deps: PermissionsOpDeps = {
      dbClient: baseClient.getDb(),
      baseLogger,
    };
    const newClient = baseClient.mixin(
      withNewMembers({
        ..._buildPermissionsQueries(deps),
        ..._buildPermissionsMutations(deps),
      }),
    );
    return withQueryHooks(newClient, {
      queryFns: [
        "getRoleGroupsWithMatrices",
        "getMemberAppRoles",
        "getMemberUserGroupIds",
        "getResourceEffectiveRole",
        "getUserGroups",
      ],
      mutationFns: [
        "saveMemberWorkspaceRoles",
        "createCustomRoleGroup",
        "updateCustomRoleGroup",
        "deleteCustomRoleGroup",
        "saveUserGroup",
        "deleteUserGroup",
      ],
    });
  });
}

/** Client for workspace role groups, member permissions, and user groups. */
export const PermissionsClient = _createPermissionsClient(AvaSupabase.db());

export type { RoleGroupWithMatrix } from "./createRoleGroupWithMatrixFromRow";

export type { ResourceType, UserGroupRow } from "./PermissionsClient.types";
