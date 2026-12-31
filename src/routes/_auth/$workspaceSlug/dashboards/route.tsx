import { createFileRoute, Outlet } from "@tanstack/react-router";
import { RouteMiddleware } from "@/utils/RouteMiddleware";

function DataPagesLayout(): JSX.Element {
  return <Outlet />;
}

/**
 * Registers the `_auth/$workspaceSlug/dashboards` route and its page component.
 */
export const Route = createFileRoute("/_auth/$workspaceSlug/dashboards")({
  beforeLoad: RouteMiddleware.BeforeLoad.checkUserPermissions({
    permissionKey: "data_pages__can_view_data_page",
    appLabel: "Dashboards",
    resourceFallback: {
      type: "data_page",
      idParam: "dataPageId",
      minRole: "viewer",
    },
  }),
  component: DataPagesLayout,
});
