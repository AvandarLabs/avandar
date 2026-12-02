import { Trans } from "@lingui/react/macro";
import { Menu } from "@mantine/core";
import { IconPlus, IconUser } from "@tabler/icons-react";
import { useRouter } from "@tanstack/react-router";
import { NavbarSwitchWorkspaceSubmenu } from "@/components/AppShell/Navbar/NavbarSwitchWorkspaceSubmenu";
import { OfflineGated } from "@/components/offline/OfflineGated/OfflineGated";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { AppLink } from "@/config/AppLinks/AppLinks";
import type { ReactNode } from "react";

type Props = {
  profileLink: AppLink;
  isOnline: boolean;
  userWorkspaces?: readonly Workspace.T[];
  currentWorkspace?: Workspace.WithSubscription;
  onOpenCreateWorkspace: () => void;
};

/** Renders profile, create-workspace, and workspace-switcher menu items. */
export function NavbarWorkspaceProfileItems({
  profileLink,
  isOnline,
  userWorkspaces,
  currentWorkspace,
  onOpenCreateWorkspace,
}: Readonly<Props>): ReactNode {
  const router = useRouter();
  const hasMultipleWorkspaces = (userWorkspaces?.length ?? 0) > 1;

  return (
    <>
      <Menu.Item
        leftSection={<IconUser size={16} stroke={1.5} aria-hidden />}
        onClick={() => {
          router.navigate({ to: profileLink.to });
        }}
      >
        <Trans>Profile</Trans>
      </Menu.Item>
      <OfflineGated isBlocked={!isOnline}>
        <Menu.Item
          leftSection={<IconPlus size={16} stroke={1.5} aria-hidden />}
          onClick={onOpenCreateWorkspace}
        >
          <Trans>Create Workspace</Trans>
        </Menu.Item>
      </OfflineGated>
      {hasMultipleWorkspaces && userWorkspaces ? (
        <NavbarSwitchWorkspaceSubmenu
          userWorkspaces={userWorkspaces}
          currentWorkspace={currentWorkspace}
        />
      ) : null}
    </>
  );
}
