import { propEq } from "@avandar/utils";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { WorkspaceClient } from "@/clients/WorkspaceClient";
import { RootLayout } from "@/components/layouts/RootLayout/RootLayout";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import type { Workspace } from "$/models/Workspace/Workspace";

/**
 * Renders the workspace-mode root layout.
 * Registered by `Route` as its component.
 */
function WorkspaceRootLayout() {
  return <RootLayout mode="workspace" />;
}

/** Resolves workspace access and renders the authenticated app shell. */
export const Route = createFileRoute("/_auth/$workspaceSlug")({
  component: WorkspaceRootLayout,
  loader: async ({
    params,
    context,
  }): Promise<Workspace.WithSubscription | undefined> => {
    const { queryClient } = context;
    const { workspaceSlug } = params;
    const workspaces = await WorkspaceClient.getWorkspacesOfCurrentUser();
    queryClient.setQueryData(
      WorkspaceClient.QueryKeys.getWorkspacesOfCurrentUser(),
      workspaces,
    );
    const workspaceToLoad = workspaces.find(propEq("slug", workspaceSlug));
    if (!workspaceToLoad) {
      throw redirect({ to: AppLinks.invalidWorkspace.to });
    }

    // `useCurrentWorkspace` reads this loader value as the authoritative
    // workspace context for descendants of this route.
    return workspaceToLoad;
  },
});
