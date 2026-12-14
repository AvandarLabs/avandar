import { createFileRoute, Outlet } from "@tanstack/react-router";
import { RouteMiddleware } from "@/utils/RouteMiddleware";

function DashboardsLayout(): JSX.Element {
  return <Outlet />;
}

/**
 * Registers the `_auth/$workspaceSlug/dashboards` route and its page component.
 */
export const Route = createFileRoute("/_auth/$workspaceSlug/dashboards")({
  beforeLoad: RouteMiddleware.BeforeLoad.checkUserPermissions({
    permissionKey: "dashboards__can_view_dashboard",
    appLabel: "Dashboards",
    resourceFallback: {
      type: "dashboard",
      idParam: "dashboardId",
      minRole: "viewer",
    },
  }),
  component: DashboardsLayout,
});
