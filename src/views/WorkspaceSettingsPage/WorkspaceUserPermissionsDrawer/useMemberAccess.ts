import { PermissionsClient } from "@/clients/permissions/PermissionsClient";
import { ALWAYS_REFETCH_ON_MOUNT } from "@/config/queryOptions.constants";
import { useIsOnline } from "@/lib/hooks/browser/useIsOnline/useIsOnline";
import type { UserAppRolesMatrix } from "$/models/Permissions/Permissions";
import type { UserProfile } from "$/models/User/UserProfile";
import type { UserGroupRow } from "@/clients/permissions/PermissionsClient";

type MemberAccess =
  | { status: "loading" }
  | { status: "failed"; error: Error; onRetry: () => void }
  | {
      status: "ready";
      roleMatrix: UserAppRolesMatrix;
      userGroupIds: readonly string[];
      userGroups: readonly UserGroupRow[];
      isFetchingUserGroups: boolean;
    };

/** Returns the error that keeps the form from being filled in, if any. */
function _getReadError({
  accessError,
  isAccessUsable,
  userGroupsError,
}: Readonly<{
  accessError: Error | null;
  isAccessUsable: boolean;
  userGroupsError: Error | null;
}>): Error | null {
  return (isAccessUsable ? null : accessError) ?? userGroupsError;
}

/** Reads again everything that the form is filled from. */
function _refetchAll(queries: ReadonlyArray<{ refetch: () => unknown }>): void {
  queries.forEach((query) => {
    void query.refetch();
  });
}

/**
 * Reads a member's role and groups again on every mount. The form saves both,
 * so an old copy of either would undo a change made since. Only without a
 * connection does the last known copy count as ready.
 *
 * It also waits for the groups of the workspace, which give each of the
 * member's groups its name.
 */
export function useMemberAccess(
  member: UserProfile.WorkspaceMember,
): MemberAccess {
  const { workspaceId, userId } = member;
  const isOnline = useIsOnline();
  const [roleMatrix, , roleQuery] = PermissionsClient.useGetMemberAppRoles({
    workspaceId,
    userId,
    useQueryOptions: ALWAYS_REFETCH_ON_MOUNT,
  });
  // The member's `tags` come from one list for the whole workspace, which the
  // API cuts off at its row limit. Saving would remove a group missing there.
  const [userGroupIds, , groupIdsQuery] =
    PermissionsClient.useGetMemberUserGroupIds({
      workspaceId,
      userId,
      useQueryOptions: ALWAYS_REFETCH_ON_MOUNT,
    });
  const [userGroups, , userGroupsQuery] = PermissionsClient.useGetUserGroups({
    workspaceId,
    useQueryOptions: ALWAYS_REFETCH_ON_MOUNT,
  });

  if (roleQuery.isFetching || groupIdsQuery.isFetching) {
    return { status: "loading" };
  }
  const error = _getReadError({
    accessError: roleQuery.error ?? groupIdsQuery.error,
    isAccessUsable: !isOnline && !!roleMatrix && !!userGroupIds,
    userGroupsError: userGroups ? null : userGroupsQuery.error,
  });
  if (error) {
    const onRetry = (): void => {
      _refetchAll([roleQuery, groupIdsQuery, userGroupsQuery]);
    };
    return { status: "failed", error, onRetry };
  }
  return roleMatrix && userGroupIds && userGroups
    ? {
        status: "ready",
        roleMatrix,
        userGroupIds,
        userGroups,
        isFetchingUserGroups: userGroupsQuery.isFetching,
      }
    : { status: "loading" };
}
