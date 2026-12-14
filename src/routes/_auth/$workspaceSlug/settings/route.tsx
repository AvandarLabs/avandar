import { createFileRoute } from "@tanstack/react-router";
import { RouteMiddleware } from "@/utils/RouteMiddleware";

/**
 * Registers the `_auth/$workspaceSlug/settings` route and its page component.
 */
export const Route = createFileRoute("/_auth/$workspaceSlug/settings")({
  beforeLoad: RouteMiddleware.BeforeLoad.checkUserPermissions({
    permissionKey: "settings__can_manage_workspace_users",
    appLabel: "Workspace Settings",
  }),
});
