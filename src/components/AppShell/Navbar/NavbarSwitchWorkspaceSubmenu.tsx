import { Trans } from "@lingui/react/macro";
import { Menu } from "@mantine/core";
import { IconSwitch2 } from "@tabler/icons-react";
import { useNavigate } from "@tanstack/react-router";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactNode } from "react";

type Props = {
  userWorkspaces: readonly Workspace.T[];
  currentWorkspace?: Workspace.WithSubscription;
};

/** Submenu listing workspaces available to switch to from the navbar. */
export function NavbarSwitchWorkspaceSubmenu({
  userWorkspaces,
  currentWorkspace,
}: Readonly<Props>): ReactNode {
  const navigate = useNavigate();

  return (
    <Menu.Sub>
      <Menu.Sub.Target>
        <Menu.Sub.Item
          leftSection={<IconSwitch2 size={16} stroke={1.5} aria-hidden />}
        >
          <Trans>Switch Workspace</Trans>
        </Menu.Sub.Item>
      </Menu.Sub.Target>
      <Menu.Sub.Dropdown>
        {userWorkspaces.map((workspaceItem) => {
          return (
            <Menu.Item
              key={workspaceItem.id}
              onClick={() => {
                navigate(AppLinks.workspaceHome(workspaceItem.slug));
              }}
              disabled={
                currentWorkspace && workspaceItem.slug === currentWorkspace.slug
              }
            >
              {workspaceItem.name}
            </Menu.Item>
          );
        })}
      </Menu.Sub.Dropdown>
    </Menu.Sub>
  );
}
