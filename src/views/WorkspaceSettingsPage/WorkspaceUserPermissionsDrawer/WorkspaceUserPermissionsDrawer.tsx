import { prop } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { Center, Drawer, Loader, Title } from "@mantine/core";
import { PermissionsClient } from "@/clients/permissions/PermissionsClient";
import { ALWAYS_REFETCH_ON_MOUNT } from "@/config/queryOptions.constants";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { WorkspaceMemberPermissionsEditor } from "@/views/WorkspaceSettingsPage/WorkspaceUserPermissionsDrawer/WorkspaceMemberPermissionsEditor";
import type { UserAppRolesMatrix } from "$/models/Permissions/Permissions";
import type { WorkspaceMemberProfile } from "$/models/User/UserProfile.types";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  RoleGroupWithMatrix,
  UserGroupRow,
} from "@/clients/permissions/PermissionsClient";

type Props = {
  isOpen: boolean;
  onClose: () => void;
  member: WorkspaceMemberProfile | null;
  roleGroups: readonly RoleGroupWithMatrix[];
  roleGroupsFetching: boolean;
};

type MemberPermissionsDrawerData = {
  workspaceId: Workspace.Id;
  remoteMatrix: UserAppRolesMatrix | undefined;
  initialTagIds: string[];
  userGroups: UserGroupRow[];
  userGroupsFetching: boolean;
  isEditorReady: boolean;
};

function useMemberPermissionsDrawerData({
  isOpen,
  member,
}: {
  isOpen: boolean;
  member: WorkspaceMemberProfile | null;
}): MemberPermissionsDrawerData {
  const workspace = useCurrentWorkspace();
  const [remoteMatrix, remoteMatrixLoading] =
    PermissionsClient.useGetMemberAppRoles({
      workspaceId: workspace.id,
      userId: member?.userId,
      useQueryOptions: { enabled: isOpen && member !== null },
    });
  const [userGroups = [], , userGroupsQuery] =
    PermissionsClient.useGetUserGroups({
      workspaceId: workspace.id,
      useQueryOptions: { ...ALWAYS_REFETCH_ON_MOUNT, enabled: isOpen },
    });
  return {
    workspaceId: workspace.id,
    remoteMatrix,
    initialTagIds: (member?.tags ?? []).map(prop("id")),
    userGroups,
    // `isFetching`, not `isLoading`: a restored persisted cache renders
    // immediately while the mount refetch is still in flight, and picking
    // from a list that is about to change would drop groups the member
    // should keep.
    userGroupsFetching: userGroupsQuery.isFetching,
    isEditorReady:
      member !== null && !remoteMatrixLoading && remoteMatrix !== undefined,
  };
}

/**
 * Provides a drawer for editing a member's role assignments and tags.
 * Use it, for example, when editing a workspace member's access.
 */
export function WorkspaceUserPermissionsDrawer({
  isOpen,
  onClose,
  member,
  roleGroups,
  roleGroupsFetching,
}: Props): JSX.Element | null {
  const { t } = useLingui();
  const data = useMemberPermissionsDrawerData({ isOpen, member });

  return (
    <Drawer
      opened={isOpen}
      onClose={onClose}
      title={
        member ? (
          <Title order={4}>{t`Edit access for ${member.displayName}`}</Title>
        ) : null
      }
      position="right"
      size="lg"
    >
      {member ? (
        data.isEditorReady && data.remoteMatrix !== undefined ? (
          <WorkspaceMemberPermissionsEditor
            key={member.userId}
            member={member}
            initialMatrix={data.remoteMatrix}
            initialTagIds={data.initialTagIds}
            userGroups={data.userGroups}
            userGroupsFetching={data.userGroupsFetching}
            roleGroups={roleGroups}
            roleGroupsFetching={roleGroupsFetching}
            workspaceId={data.workspaceId}
            onClose={onClose}
          />
        ) : (
          <Center py="xl">
            <Loader />
          </Center>
        )
      ) : null}
    </Drawer>
  );
}
