import { createFileRoute, notFound } from "@tanstack/react-router";
import { z } from "zod";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { UserClient } from "@/clients/UserClient";
import { DataPageAccessDeniedView } from "@/views/DataPagesApp/DataPageViewerView/DataPageAccessDeniedView/DataPageAccessDeniedView";
import { DataPageViewerView } from "@/views/DataPagesApp/DataPageViewerView/DataPageViewerView";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import type { DataPage } from "$/models/DataPage/DataPage";

/**
 * `tile` names a DataViz block to scroll to and highlight, set by a link to
 * one tile, such as a tile mentioned in a comment. An empty or malformed
 * value is dropped rather than failing the page.
 */
const DataPagePreviewSearchSchema = z.object({
  tile: z.string().min(1).optional().catch(undefined),
});

/**
 * Renders an authenticated data page preview. The editor return control is
 * available only to users who currently have at least editor access.
 */
export const Route = createFileRoute(
  "/_auth/$workspaceSlug/dashboards/preview/$dataPageId",
)({
  validateSearch: DataPagePreviewSearchSchema,
  loader: async ({ params }) => {
    const dataPage = await DataPageClient.getById({
      id: params.dataPageId as DataPage.Id,
    });
    if (!dataPage) {
      throw notFound();
    }

    const canEdit = await UserClient.canAccessResource({
      resourceType: "data_page",
      resourceId: params.dataPageId,
      minRole: "editor",
    });

    // A draft is not ready for anyone but the people who can edit it, so a
    // viewer may open a data page only once it is published.
    const isAccessDenied = !canEdit && dataPage.visibility === "draft";

    return { dataPage, canEdit, isAccessDenied };
  },
  component: DataPagePreviewPage,
});

function DataPagePreviewPage() {
  const { workspaceSlug } = Route.useParams();
  const { dataPage, canEdit, isAccessDenied } = Route.useLoaderData();
  const { tile } = Route.useSearch();
  if (isAccessDenied) {
    return <DataPageAccessDeniedView />;
  }

  return (
    <DataExplorerStateManager.Provider>
      <DataPageViewerView
        dataPage={dataPage}
        mode="preview"
        workspaceSlug={workspaceSlug}
        canEdit={canEdit}
        highlightedTileId={tile}
      />
    </DataExplorerStateManager.Provider>
  );
}
