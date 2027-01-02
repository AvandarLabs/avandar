import { Trans } from "@lingui/react/macro";
import { Loader, Menu, UnstyledButton } from "@mantine/core";
import { IconLogout } from "@tabler/icons-react";
import { NavbarWorkspaceMenuPill } from "@/components/AppShell/Navbar/NavbarWorkspaceMenuPill/NavbarWorkspaceMenuPill";
import { NavbarWorkspaceProfileItems } from "@/components/AppShell/Navbar/NavbarWorkspaceProfileItems";
import css from "./NavbarWorkspaceMenu.module.css";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { AppLink } from "@/config/AppLinks/AppLinks";
import type { ReactNode } from "react";

type Props = {
  title?: string;
  profileLink?: AppLink;
  isOnline: boolean;
  userWorkspaces?: readonly Workspace.T[];
  currentWorkspace?: Workspace.WithSubscription;
  isSignOutPending: boolean;
  onOpenCreateWorkspace: () => void;
  onSignOut: () => void;
};

/** Renders the navbar header dropdown for profile, workspaces, and sign-out. */
export function NavbarWorkspaceMenu(props: Readonly<Props>): ReactNode {
  return (
    <Menu shadow="md" width="max-content">
      <Menu.Target>
        <UnstyledButton w="100%" ta="left">
          <NavbarWorkspaceMenuPill title={props.title} />
        </UnstyledButton>
      </Menu.Target>
      <Menu.Dropdown className={css.workspaceMenuDropdown}>
        {props.profileLink ? (
          <NavbarWorkspaceProfileItems
            profileLink={props.profileLink}
            isOnline={props.isOnline}
            userWorkspaces={props.userWorkspaces}
            currentWorkspace={props.currentWorkspace}
            onOpenCreateWorkspace={props.onOpenCreateWorkspace}
          />
        ) : null}
        <Menu.Item
          leftSection={<IconLogout size={16} stroke={1.5} aria-hidden />}
          rightSection={props.isSignOutPending ? <Loader size={14} /> : null}
          onClick={props.onSignOut}
        >
          <Trans>Sign Out</Trans>
        </Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}
