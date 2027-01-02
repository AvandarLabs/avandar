import { Center, Loader } from "@mantine/core";
import { MemberAccessLoadError } from "@/views/WorkspaceSettingsPage/WorkspaceUserPermissionsDrawer/MemberAccessLoadError";
import { useMemberAccess } from "@/views/WorkspaceSettingsPage/WorkspaceUserPermissionsDrawer/useMemberAccess";
import { WorkspaceMemberPermissionsEditor } from "@/views/WorkspaceSettingsPage/WorkspaceUserPermissionsDrawer/WorkspaceMemberPermissionsEditor";
import type { WorkspaceMemberProfile } from "$/models/User/UserProfile.types";

type Props = {
  member: WorkspaceMemberProfile;
  onClose: () => void;
};

/**
 * Loads a member's current access, then shows the form that edits it. Mount it
 * each time someone starts editing, with `key={member.userId}`.
 */
export function WorkspaceMemberPermissions({
  member,
  onClose,
}: Props): JSX.Element {
  const { workspaceId, displayName } = member;
  const access = useMemberAccess(member);

  return access.status === "ready" ? (
    <WorkspaceMemberPermissionsEditor
      member={member}
      initialMatrix={access.roleMatrix}
      initialTagIds={access.userGroupIds}
      userGroups={access.userGroups}
      // `isFetching`, not `isLoading`: a restored persisted cache renders
      // immediately while the mount refetch is still in flight, and picking
      // from a list that is about to change would drop groups the member
      // should keep.
      userGroupsFetching={access.isFetchingUserGroups}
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
