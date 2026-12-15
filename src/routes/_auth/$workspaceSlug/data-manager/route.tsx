import { createFileRoute } from "@tanstack/react-router";
import { RouteMiddleware } from "@/utils/RouteMiddleware";
import { DataManagerApp } from "@/views/DataManagerApp/DataManagerApp";

/**
 * Registers the `_auth/$workspaceSlug/data-manager` route and its page
 * component.
 */
export const Route = createFileRoute("/_auth/$workspaceSlug/data-manager")({
  beforeLoad: RouteMiddleware.BeforeLoad.checkUserPermissions({
    permissionKey: "data_sources__can_list_sources",
    appLabel: "Data Sources",
    resourceFallback: {
      type: "dataset",
      idParam: "datasetId",
      minRole: "viewer",
    },
  }),
  component: DataManagerApp,
});
