import { where } from "@avandar/utils";
import { Outlet } from "@tanstack/react-router";
import { useMemo } from "react";
import { ConceptClient } from "@/clients/ontology/ConceptClient";
import { makeMainNavbarLinksFromPermissions } from "@/components/layouts/RootLayout/makeMainNavbarLinksFromPermissions";
import { useSpotlightActions } from "@/components/layouts/RootLayout/useSpotlightActions/useSpotlightActions";
import { WorkspaceLayoutContents } from "@/components/layouts/RootLayout/WorkspaceLayoutContents";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import { NavbarLinks } from "@/config/NavbarLinks/NavbarLinks";
import { useHasPermission } from "@/hooks/permissions/useHasPermission/useHasPermission";
import { useIsGlobalAdmin } from "@/hooks/permissions/useIsGlobalAdmin/useIsGlobalAdmin";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { useWorkspaceLanguage } from "@/i18n/useLanguagePreference";
import { WorkspaceI18nProvider } from "@/i18n/WorkspaceI18nProvider";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { NavbarLink } from "@/config/NavbarLinks/NavbarLinks";
import type { ReactNode } from "react";

type Props = {
  /**
   * The main content of the app shell.
   * Defaults to `<Outlet />` so it can be used in a router.
   */
  children?: ReactNode;
};

type WorkspaceNavConfig = {
  mainNavBarLinks: NavbarLink[];
  utilityNavBarLinks: NavbarLink[];
  profileLink: ReturnType<typeof AppLinks.profile>;
};

function useWorkspaceNavPermissions() {
  return {
    canAccessDataSources: useHasPermission("data_sources__can_list_sources"),
    canAccessDataExplorer: useHasPermission("data_explorer__can_run_query"),
    canAccessDashboards: useHasPermission("dashboards__can_view_dashboard"),
    canAccessMaps: useHasPermission("gis__can_view_map"),
    canAccessCaseTypes: useHasPermission("case_types__can_view_case_type"),
    canAccessCaseRecords: useHasPermission("case_records__can_view_record"),
    canAccessSettings: useIsGlobalAdmin(),
  };
}

function useWorkspaceNavigation({
  workspaceId,
  workspaceSlug,
}: Readonly<{
  workspaceId: Workspace.Id;
  workspaceSlug: string;
}>): WorkspaceNavConfig {
  const { canAccessSettings, ...mainPermissions } =
    useWorkspaceNavPermissions();
  const [concepts] = ConceptClient.useGetAll(
    where("workspace_id", "eq", workspaceId),
  );
  const individualManagerLinks: NavbarLink[] = useMemo(() => {
    return (concepts ?? []).map((concept) => {
      return NavbarLinks.individualManagerHome({
        workspaceSlug,
        conceptId: concept.id,
        conceptName: concept.name,
      });
    });
  }, [workspaceSlug, concepts]);
  const mainNavBarLinks = makeMainNavbarLinksFromPermissions({
    workspaceSlug,
    ...mainPermissions,
    individualManagerLinks,
  });
  const utilityNavBarLinks = useMemo(() => {
    return canAccessSettings
      ? [NavbarLinks.workspaceSettings(workspaceSlug)]
      : [];
  }, [workspaceSlug, canAccessSettings]);
  const profileLink = useMemo(() => {
    return AppLinks.profile(workspaceSlug);
  }, [workspaceSlug]);

  return { mainNavBarLinks, utilityNavBarLinks, profileLink };
}

/**
 * Renders the localized workspace shell and its permission-aware navigation.
 */
export function WorkspaceLayout({ children = <Outlet /> }: Props): JSX.Element {
  const workspace = useCurrentWorkspace();
  const { locale } = useWorkspaceLanguage(workspace.id);
  const spotlightActions = useSpotlightActions(workspace.slug);
  const { mainNavBarLinks, utilityNavBarLinks, profileLink } =
    useWorkspaceNavigation({
      workspaceId: workspace.id,
      workspaceSlug: workspace.slug,
    });

  // The contents are keyed by workspace so a switch remounts every
  // workspace-scoped store below them. Do not remove the key: the workspace
  // switcher only changes `$workspaceSlug`, which the router does not remount
  // on, so the Data Explorer query, the chat thread and its persisted copy,
  // the dashboard editor and the tutorial would carry one workspace's state
  // into the next.
  return (
    <WorkspaceI18nProvider locale={locale}>
      <WorkspaceLayoutContents
        key={workspace.id}
        workspace={workspace}
        profileLink={profileLink}
        mainNavBarLinks={mainNavBarLinks}
        utilityNavBarLinks={utilityNavBarLinks}
        spotlightActions={spotlightActions}
      >
        {children}
      </WorkspaceLayoutContents>
    </WorkspaceI18nProvider>
  );
}
