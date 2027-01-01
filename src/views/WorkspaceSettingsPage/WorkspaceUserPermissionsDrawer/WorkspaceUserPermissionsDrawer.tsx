import { useLingui } from "@lingui/react/macro";
import { Drawer, Title } from "@mantine/core";
import { WorkspaceMemberPermissions } from "@/views/WorkspaceSettingsPage/WorkspaceUserPermissionsDrawer/WorkspaceMemberPermissions";
import type { WorkspaceMemberProfile } from "$/models/User/UserProfile.types";
import type { RoleGroupWithMatrix } from "@/clients/permissions/PermissionsClient";

type Props = {
  isOpen: boolean;
  onClose: () => void;
  member: WorkspaceMemberProfile | null;
  roleGroups: readonly RoleGroupWithMatrix[];
  roleGroupsFetching: boolean;
};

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
      {isOpen && member ? (
        <WorkspaceMemberPermissions
          key={member.userId}
          member={member}
          roleGroups={roleGroups}
          roleGroupsFetching={roleGroupsFetching}
          onClose={onClose}
        />
      ) : null}
    </Drawer>
  );
}
