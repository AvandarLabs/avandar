import { PermissionsClient } from "@/clients/permissions/PermissionsClient";
import { ALWAYS_REFETCH_ON_MOUNT } from "@/config/queryOptions.constants";
import { useIsOnline } from "@/lib/hooks/browser/useIsOnline/useIsOnline";
import type { UserAppRolesMatrix } from "$/models/Permissions/Permissions";
import type { WorkspaceMemberProfile } from "$/models/User/UserProfile.types";

type UserGroups = NonNullable<
  ReturnType<typeof PermissionsClient.useGetUserGroups>[0]
>;

type MemberAccess =
  | { status: "loading" }
  | { status: "failed"; error: Error; onRetry: () => void }
  | {
      status: "ready";
      roleMatrix: UserAppRolesMatrix;
      userGroupIds: readonly string[];
      userGroups: UserGroups;
      isFetchingUserGroups: boolean;
    };

/**
 * Reads a member's role and groups again on every mount. The form saves both,
 * so an old copy of either would undo a change made since. Only without a
 * connection does the last known copy count as ready.
 *
 * It also waits for the groups of the workspace, which give each of the
 * member's groups its name.
 */
export function useMemberAccess(member: WorkspaceMemberProfile): MemberAccess {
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
  const accessError = roleQuery.error ?? groupIdsQuery.error;
  const isAccessUsable = !isOnline && !!roleMatrix && !!userGroupIds;
  const error =
    (isAccessUsable ? null : accessError) ??
    (userGroups ? null : userGroupsQuery.error);
  if (error) {
    const onRetry = (): void => {
      void roleQuery.refetch();
      void groupIdsQuery.refetch();
      void userGroupsQuery.refetch();
    };
    return { status: "failed", error, onRetry };
  }
  if (!roleMatrix || !userGroupIds || !userGroups) {
    return { status: "loading" };
  }
  return {
    status: "ready",
    roleMatrix,
    userGroupIds,
    userGroups,
    isFetchingUserGroups: userGroupsQuery.isFetching,
  };
}
