import { createFileRoute } from "@tanstack/react-router";
import { WorkspaceSettingsPage } from "@/views/WorkspaceSettingsPage/WorkspaceSettingsPage";

/**
 * Registers the `_auth/$workspaceSlug/settings/$tabName` route and its page
 * component.
 */
export const Route = createFileRoute("/_auth/$workspaceSlug/settings/$tabName")(
  {
    component: WorkspaceSettingsPage,
  },
);
