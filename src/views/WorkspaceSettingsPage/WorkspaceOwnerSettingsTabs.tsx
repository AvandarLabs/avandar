import { Tabs } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { WorkspaceBillingView } from "@/views/WorkspaceSettingsPage/WorkspaceBillingView/WorkspaceBillingView";
import { PrivacyLogTab } from "./PrivacyLogTab/PrivacyLogTab";
import { WorkspaceGeneralTab } from "./WorkspaceGeneralTab/WorkspaceGeneralTab";
import { WorkspaceLanguageTab } from "./WorkspaceLanguageTab/WorkspaceLanguageTab";
import { WorkspacePluginsTab } from "./WorkspacePluginsTab/WorkspacePluginsTab";
import { WorkspaceRolesTab } from "./WorkspaceRolesTab/WorkspaceRolesTab";
import { WorkspaceTagsTab } from "./WorkspaceTagsTab/WorkspaceTagsTab";
import { WorkspaceUsersTab } from "./WorkspaceUsersTab/WorkspaceUsersTab";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactNode } from "react";

const OWNER_TAB_IDS = [
  "general",
  "users",
  "roles",
  "tags",
  "language",
  "plugins",
  "privacy",
  "billing",
] as const;

type OwnerTabId = (typeof OWNER_TAB_IDS)[number];

function _isOwnerTabId(value: string): value is OwnerTabId {
  return (OWNER_TAB_IDS as readonly string[]).includes(value);
}

type Props = {
  workspace: Workspace.WithSubscription;
  tabName: string;
  onTabChange: (nextTabName: string) => void;
};

function useOwnerTabHeaders(): Record<OwnerTabId, string> {
  const { t } = useLingui();
  return {
    general: t`General`,
    users: t`Members`,
    roles: t`Roles & Permissions`,
    tags: t`User groups`,
    language: t`Language`,
    plugins: t`Plugins`,
    privacy: t`Privacy log`,
    billing: t`Billing`,
  };
}

function _buildOwnerTabPanels(
  workspace: Workspace.WithSubscription,
): Record<OwnerTabId, () => ReactNode> {
  return {
    general: () => {
      return <WorkspaceGeneralTab workspace={workspace} isWorkspaceOwner />;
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
    billing: () => {
      return <WorkspaceBillingView />;
    },
  };
}

/** Settings tab bar for the workspace owner, including the Billing tab. */
export function WorkspaceOwnerSettingsTabs(props: Props): ReactNode {
  const renderTabHeader = useOwnerTabHeaders();
  return (
    <Tabs
      tabIds={OWNER_TAB_IDS}
      value={_isOwnerTabId(props.tabName) ? props.tabName : "general"}
      onTabChange={props.onTabChange}
      renderTabHeader={renderTabHeader}
      renderTabPanel={_buildOwnerTabPanels(props.workspace)}
    />
  );
}
