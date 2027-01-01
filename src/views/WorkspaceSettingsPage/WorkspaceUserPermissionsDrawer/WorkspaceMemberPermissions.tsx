import { Center, Loader } from "@mantine/core";
import { PermissionsClient } from "@/clients/permissions/PermissionsClient";
import { WorkspaceClient } from "@/clients/WorkspaceClient";
import { ALWAYS_REFETCH_ON_MOUNT } from "@/config/queryOptions.constants";
import { useIsOnline } from "@/lib/hooks/browser/useIsOnline/useIsOnline";
import { MemberAccessLoadError } from "@/views/WorkspaceSettingsPage/WorkspaceUserPermissionsDrawer/MemberAccessLoadError";
import { WorkspaceMemberPermissionsEditor } from "@/views/WorkspaceSettingsPage/WorkspaceUserPermissionsDrawer/WorkspaceMemberPermissionsEditor";
import type { UserAppRolesMatrix } from "$/models/Permissions/Permissions";
import type { WorkspaceMemberProfile } from "$/models/User/UserProfile.types";
import type { RoleGroupWithMatrix } from "@/clients/permissions/PermissionsClient";

type Props = {
  member: WorkspaceMemberProfile;
  roleGroups: readonly RoleGroupWithMatrix[];
  roleGroupsFetching: boolean;
  onClose: () => void;
};

type MemberAccess =
  | { status: "loading" }
  | { status: "failed"; error: Error; onRetry: () => void }
  | {
      status: "ready";
      roleMatrix: UserAppRolesMatrix;
      userGroupIds: readonly string[];
    };

/**
 * Reads a member's role and groups again on every mount. The form saves both,
 * so an old copy of either would undo a change made since. Only without a
 * connection does the last known copy count as ready.
 */
function useMemberAccess(member: WorkspaceMemberProfile): MemberAccess {
  const { workspaceId, userId } = member;
  const isOnline = useIsOnline();
  const [roleMatrix, , roleQuery] = PermissionsClient.useGetMemberAppRoles({
    workspaceId,
    userId,
    useQueryOptions: ALWAYS_REFETCH_ON_MOUNT,
  });
  const [members, , membersQuery] = WorkspaceClient.useGetUsersForWorkspace({
    workspaceId,
    useQueryOptions: ALWAYS_REFETCH_ON_MOUNT,
  });

  if (roleQuery.isFetching || membersQuery.isFetching) {
    return { status: "loading" };
  }
  const error = roleQuery.error ?? membersQuery.error;
  if (error && (isOnline || !roleMatrix || !members)) {
    return {
      status: "failed",
      error,
      onRetry: () => {
        void roleQuery.refetch();
        void membersQuery.refetch();
      },
    };
  }
  if (!roleMatrix || !members) {
    return { status: "loading" };
  }
  const currentMember = members.find((listed) => {
    return listed.userId === userId;
  });
  return {
    status: "ready",
    roleMatrix,
    userGroupIds: (currentMember ?? member).tags.map((tag) => {
      return tag.id;
    }),
  };
}

/**
 * Loads a member's current access, then shows the form that edits it. Mount it
 * each time someone starts editing, with `key={member.userId}`.
 */
export function WorkspaceMemberPermissions({
  member,
  roleGroups,
  roleGroupsFetching,
  onClose,
}: Props): JSX.Element {
  const { workspaceId, displayName } = member;
  const access = useMemberAccess(member);
  const [userGroups = [], , userGroupsQuery] =
    PermissionsClient.useGetUserGroups({
      workspaceId,
      useQueryOptions: ALWAYS_REFETCH_ON_MOUNT,
    });

  return access.status === "ready" ? (
    <WorkspaceMemberPermissionsEditor
      member={member}
      initialMatrix={access.roleMatrix}
      initialTagIds={access.userGroupIds}
      userGroups={userGroups}
      // `isFetching`, not `isLoading`: a restored persisted cache renders
      // immediately while the mount refetch is still in flight, and picking
      // from a list that is about to change would drop groups the member
      // should keep.
      userGroupsFetching={userGroupsQuery.isFetching}
      roleGroups={roleGroups}
      roleGroupsFetching={roleGroupsFetching}
      workspaceId={workspaceId}
      onClose={onClose}
    />
  ) : access.status === "failed" ? (
    <MemberAccessLoadError
      error={access.error}
      displayName={displayName}
      onRetry={access.onRetry}
    />
  ) : (
    <Center py="xl">
      <Loader />
    </Center>
  );
}
