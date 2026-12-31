import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { UserClient } from "@/clients/UserClient";
import { DataPageEditorView } from "@/views/DataPagesApp/DataPageEditorView/DataPageEditorView";
import type { DataPage } from "$/models/DataPage/DataPage";

/** Renders the data page editor for users with at least editor access. */
export const Route = createFileRoute(
  "/_auth/$workspaceSlug/dashboards/edit/$dataPageId",
)({
  beforeLoad: async ({ params }) => {
    const canEdit = await UserClient.canAccessResource({
      resourceType: "data_page",
      resourceId: params.dataPageId,
      minRole: "editor",
    });

    if (!canEdit) {
      throw redirect({
        to: "/$workspaceSlug/dashboards/preview/$dataPageId",
        params: {
          workspaceSlug: params.workspaceSlug,
          dataPageId: params.dataPageId,
        },
        replace: true,
      });
    }
  },
  loader: async ({ params }) => {
    const dataPageId = params.dataPageId as DataPage.Id;
    // Imported here, because loaders are in the bundle every page starts with
    // and this module brings the editor's blocks.
    const { waitForDataPageSaves } =
      await import("@/views/DataPagesApp/DataPageEditorView/dataPageSaveHelpers");
    // A save from an earlier visit may still be on its way to the server.
    await waitForDataPageSaves(dataPageId);
    const dataPage = await DataPageClient.getById({ id: dataPageId });

    if (!dataPage) {
      throw notFound();
    }

    return { dataPage };
  },
  // The editor seeds its canvas once from the loaded data page.
  gcTime: 0,
  // Hovering a link would load a copy that opening the editor then starts from.
  preload: false,
  component: DataPageEditorPage,
});

function DataPageEditorPage(): JSX.Element {
  const { workspaceSlug } = Route.useParams();
  const { dataPage } = Route.useLoaderData();
  return (
    <DataPageEditorView dataPage={dataPage} workspaceSlug={workspaceSlug} />
  );
}
