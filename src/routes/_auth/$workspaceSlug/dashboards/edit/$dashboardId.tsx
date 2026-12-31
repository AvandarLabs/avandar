import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { DashboardClient } from "@/clients/dashboards/DashboardClient/DashboardClient";
import { UserClient } from "@/clients/UserClient";
import { DashboardEditorView } from "@/views/DashboardApp/DashboardEditorView/DashboardEditorView";
import type { Dashboard } from "$/models/Dashboard/Dashboard";

/** Renders the dashboard editor for users with at least editor access. */
export const Route = createFileRoute(
  "/_auth/$workspaceSlug/dashboards/edit/$dashboardId",
)({
  beforeLoad: async ({ params }) => {
    const canEdit = await UserClient.canAccessResource({
      resourceType: "dashboard",
      resourceId: params.dashboardId,
      minRole: "editor",
    });

    if (!canEdit) {
      throw redirect({
        to: "/$workspaceSlug/dashboards/preview/$dashboardId",
        params: {
          workspaceSlug: params.workspaceSlug,
          dashboardId: params.dashboardId,
        },
        replace: true,
      });
    }
  },
  loader: async ({ params }) => {
    const dashboardId = params.dashboardId as Dashboard.Id;
    // Imported here, because loaders are in the bundle every page starts with
    // and this module brings the editor's blocks.
    const { waitForDashboardSaves } =
      await import("@/views/DashboardApp/DashboardEditorView/dashboardSaveHelpers");
    // A save from an earlier visit may still be on its way to the server.
    await waitForDashboardSaves(dashboardId);
    const dashboard = await DashboardClient.getById({ id: dashboardId });

    if (!dashboard) {
      throw notFound();
    }

    return { dashboard };
  },
  // The editor seeds its canvas once from the loaded dashboard.
  gcTime: 0,
  // Hovering a link would load a copy that opening the editor then starts from.
  preload: false,
  component: DashboardEditorPage,
});

function DashboardEditorPage(): JSX.Element {
  const { workspaceSlug } = Route.useParams();
  const { dashboard } = Route.useLoaderData();
  return (
    <DashboardEditorView dashboard={dashboard} workspaceSlug={workspaceSlug} />
  );
}
