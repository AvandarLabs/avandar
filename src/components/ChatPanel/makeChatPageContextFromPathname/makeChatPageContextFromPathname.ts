import { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext";
import { getEditorDashboardIdFromPathname } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";

/**
 * Inputs for mapping a workspace pathname and explorer state into page
 * context.
 */
export type MakeChatPageContextFromPathnameOptions = {
  pathname: string;
  openDatasetId?: string;
  lastSql?: string;
  lastResultColumns?: ChatPageContext.ResultColumn[];
  lastError?: string;
};

/** Maps a workspace pathname plus explorer state into ChatPageContext. */
export function makeChatPageContextFromPathname(
  options: Readonly<MakeChatPageContextFromPathnameOptions>,
): ChatPageContext.T {
  const { pathname, openDatasetId, lastSql, lastResultColumns, lastError } =
    options;

  if (pathname.includes("/data-explorer")) {
    return ChatPageContext.createDataExplorerViewContext({
      openDatasetId,
      lastSql,
      lastResultColumns,
      lastError,
    });
  }
  if (pathname.includes("/dashboards")) {
    const dashboardId = getEditorDashboardIdFromPathname(pathname);
    return ChatPageContext.createDashboardsViewContext({ dashboardId });
  }
  if (
    pathname.includes("/data-manager") ||
    pathname.includes("/data-import") ||
    pathname.includes("/data-sources")
  ) {
    return ChatPageContext.createDataSourcesViewContext();
  }
  if (pathname.includes("/ontology-designer")) {
    return ChatPageContext.createCaseManagerViewContext();
  }
  return ChatPageContext.createOtherViewContext();
}
