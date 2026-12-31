import { ModalsProvider } from "@mantine/modals";
import { useRouterState } from "@tanstack/react-router";
import { AppDropzone } from "@/components/AppDropzone/AppDropzone";
import { AppShell } from "@/components/AppShell/AppShell";
import { ChatPanelProvider } from "@/components/ChatPanel/ChatPanelProvider/ChatPanelProvider";
import { useRootWorkspaceChecks } from "@/components/layouts/RootLayout/useRootWorkspaceChecks/useRootWorkspaceChecks";
import { NuxRoot } from "@/components/Nux/NuxRoot/NuxRoot";
import { NuxStateManager } from "@/components/Nux/NuxStateManager/NuxStateManager";
import { DEFAULT_MODAL_PROPS } from "@/config/Theme";
import { PluginHost } from "@/lib/plugins/PluginHost/PluginHost";
import { DashboardEditBridge } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridge";
import { DashboardEditorStateManager } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import type { useSpotlightActions } from "@/components/layouts/RootLayout/useSpotlightActions/useSpotlightActions";
import type { AppLinks } from "@/config/AppLinks/AppLinks";
import type { NavbarLink } from "@/config/NavbarLinks/NavbarLinks";
import type { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import type { ReactNode } from "react";

type Props = {
  workspace: ReturnType<typeof useCurrentWorkspace>;
  profileLink: ReturnType<typeof AppLinks.profile>;
  mainNavBarLinks: NavbarLink[];
  utilityNavBarLinks: NavbarLink[];
  spotlightActions: ReturnType<typeof useSpotlightActions>;
  children: ReactNode;
};

/** Provides workspace-scoped state and renders the application shell. */
export function WorkspaceLayoutContents({
  workspace,
  profileLink,
  mainNavBarLinks,
  utilityNavBarLinks,
  spotlightActions,
  children,
}: Props): JSX.Element {
  useRootWorkspaceChecks();
  const pathname = useRouterState({
    select: (routerState) => {
      return routerState.location.pathname;
    },
  });

  return (
    <ModalsProvider modalProps={DEFAULT_MODAL_PROPS}>
      <PluginHost>
        <DataExplorerStateManager.Provider>
          <DashboardEditorStateManager.Provider>
            <DashboardEditBridge pathname={pathname}>
              <ChatPanelProvider>
                <NuxStateManager.Provider>
                  <AppDropzone>
                    <AppShell
                      title={workspace.name}
                      currentWorkspace={workspace}
                      profileLink={profileLink}
                      navbarLinks={mainNavBarLinks}
                      utilityLinks={utilityNavBarLinks}
                      spotlightActions={spotlightActions}
                    >
                      {children}
                    </AppShell>
                    <NuxRoot />
                  </AppDropzone>
                </NuxStateManager.Provider>
              </ChatPanelProvider>
            </DashboardEditBridge>
          </DashboardEditorStateManager.Provider>
        </DataExplorerStateManager.Provider>
      </PluginHost>
    </ModalsProvider>
  );
}
