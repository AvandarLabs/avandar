import { Tabs } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { PrivacyLogTab } from "./PrivacyLogTab/PrivacyLogTab";
import { WorkspaceGeneralTab } from "./WorkspaceGeneralTab/WorkspaceGeneralTab";
import { WorkspaceLanguageTab } from "./WorkspaceLanguageTab/WorkspaceLanguageTab";
import { WorkspaceOwnerSettingsTabs } from "./WorkspaceOwnerSettingsTabs";
import { WorkspacePluginsTab } from "./WorkspacePluginsTab/WorkspacePluginsTab";
import { WorkspaceRolesTab } from "./WorkspaceRolesTab/WorkspaceRolesTab";
import { WorkspaceTagsTab } from "./WorkspaceTagsTab/WorkspaceTagsTab";
import { WorkspaceUsersTab } from "./WorkspaceUsersTab/WorkspaceUsersTab";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactNode } from "react";

const NON_OWNER_TAB_IDS = [
  "general",
  "users",
  "roles",
  "tags",
  "language",
  "plugins",
  "privacy",
] as const;

type NonOwnerTabId = (typeof NON_OWNER_TAB_IDS)[number];

function _isNonOwnerTabId(value: string): value is NonOwnerTabId {
  return (NON_OWNER_TAB_IDS as readonly string[]).includes(value);
}

type Props = {
  workspace: Workspace.WithSubscription;
  isWorkspaceOwner: boolean;
  tabName: string;
  onTabChange: (nextTabName: string) => void;
};

function useNonOwnerTabHeaders(): Record<NonOwnerTabId, string> {
  const { t } = useLingui();
  return {
    general: t`General`,
    users: t`Members`,
    roles: t`Roles & Permissions`,
    tags: t`User groups`,
    language: t`Language`,
    plugins: t`Plugins`,
    privacy: t`Privacy log`,
  };
}

function _buildNonOwnerTabPanels(
  workspace: Workspace.WithSubscription,
): Record<NonOwnerTabId, () => ReactNode> {
  return {
    general: () => {
      return (
        <WorkspaceGeneralTab workspace={workspace} isWorkspaceOwner={false} />
      );
    },
    users: () => {
      return <WorkspaceUsersTab />;
    },
    roles: () => {
      return <WorkspaceRolesTab />;
    },
    tags: () => {
      return <WorkspaceTagsTab />;
    },
    language: () => {
      return <WorkspaceLanguageTab />;
    },
    plugins: () => {
      return <WorkspacePluginsTab />;
    },
    privacy: () => {
      return <PrivacyLogTab />;
    },
  };
}

/** Tabbed workspace settings navigation for owners and non-owner admins. */
export function WorkspaceSettingsTabs(props: Props): ReactNode {
  const tabHeaders = useNonOwnerTabHeaders();

  if (props.isWorkspaceOwner) {
    return (
      <WorkspaceOwnerSettingsTabs
        workspace={props.workspace}
        tabName={props.tabName}
        onTabChange={props.onTabChange}
      />
    );
  }
  return (
    <Tabs
      tabIds={NON_OWNER_TAB_IDS}
      value={_isNonOwnerTabId(props.tabName) ? props.tabName : "general"}
      onTabChange={props.onTabChange}
      renderTabHeader={tabHeaders}
      renderTabPanel={_buildNonOwnerTabPanels(props.workspace)}
    />
  );
}
