import { Box, Burger, Group } from "@mantine/core";
import { NavbarWorkspaceMenu } from "@/components/AppShell/Navbar/NavbarWorkspaceMenu/NavbarWorkspaceMenu";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { AppLink } from "@/config/AppLinks/AppLinks";
import type { ReactNode } from "react";

type Props = {
  isMobileNavbarOpened: boolean;
  onToggleMobileNavbar: () => void;
  title?: string;
  profileLink?: AppLink;
  isOnline: boolean;
  userWorkspaces?: readonly Workspace.T[];
  currentWorkspace?: Workspace.WithSubscription;
  isSignOutPending: boolean;
  onOpenCreateWorkspace: () => void;
  onSignOut: () => void;
};

/** Renders the top burger toggle and workspace menu bar in the navbar. */
export function NavbarHeader(props: Readonly<Props>): ReactNode {
  return (
    <Group
      pt="xs"
      pl="xs"
      wrap="nowrap"
      gap={0}
      justify="space-between"
      w="100%"
    >
      <Burger
        opened={props.isMobileNavbarOpened}
        color="white"
        onClick={props.onToggleMobileNavbar}
        size="sm"
        hiddenFrom="sm"
      />
      <Box flex={1} miw={0} w="100%">
        <NavbarWorkspaceMenu
          title={props.title}
          profileLink={props.profileLink}
          isOnline={props.isOnline}
          userWorkspaces={props.userWorkspaces}
          currentWorkspace={props.currentWorkspace}
          isSignOutPending={props.isSignOutPending}
          onOpenCreateWorkspace={props.onOpenCreateWorkspace}
          onSignOut={props.onSignOut}
        />
      </Box>
    </Group>
  );
}
