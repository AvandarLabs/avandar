import { propEq } from "@avandar/utils";
import {
  getRouteApi,
  useNavigate,
  useRouterState,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { WorkspaceClient } from "@/clients/WorkspaceClient";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import { Logger } from "@/utils/Logger";
import type { Workspace } from "$/models/Workspace/Workspace";

// `getRouteApi` avoids statically importing the route module, which would
// pull `RootLayout` and the entire app into every hook caller and unit test.
const WORKSPACE_ROOT_ROUTE = getRouteApi("/_auth/$workspaceSlug");

/**
 * Get the current workspace.
 * This requires that we be inside a workspace route (i.e. any route
 * within `/_auth/$workspaceSlug/`)
 * @returns The current workspace
 */
export function useCurrentWorkspace(): Workspace.WithSubscription {
  const { workspaceSlug } = WORKSPACE_ROOT_ROUTE.useParams();
  const workspaceFromRoute = WORKSPACE_ROOT_ROUTE.useLoaderData();
  const [userWorkspaces, _, { isFetching, isSuccess }] =
    WorkspaceClient.useGetWorkspacesOfCurrentUser({
      useQueryOptions: {
        // never consider this stale, we will need to manually
        // invalidate this query
        staleTime: Infinity,
      },
    });
  const navigate = useNavigate();
  const isNavigating = useRouterState({
    select: (s) => {
      return s.status === "pending";
    },
  });

  // after a fetch, the query cache is the source of truth if
  // we find a workspace with the necessary slug
  const workspaceFromCache = isSuccess
    ? userWorkspaces?.find(propEq("slug", workspaceSlug))
    : undefined;

  // If the query is done and the workspace isn't found, the user
  // lost access to this workspace. Navigate in an effect to avoid
  // calling router.navigate during a render cycle.
  // Guard on isNavigating: when we're intentionally navigating away (e.g.
  // after workspace deletion), the workspace disappears from cache while
  // $workspaceSlug components are still mounted. Without this guard, the
  // effect would fire and race the intentional navigation to
  // /invalid-workspace.
  useEffect(
    function redirectMissingWorkspace() {
      if (!isSuccess || isFetching || workspaceFromCache || isNavigating) {
        return;
      }
      navigate({
        to: AppLinks.invalidWorkspace.to,
        search: {
          redirectReason: "NOT_FOUND_OR_ACCESS_REVOKED",
        },
        replace: true,
      });
    },
    [isSuccess, isFetching, workspaceFromCache, navigate, isNavigating],
  );

  if (workspaceFromCache) {
    return workspaceFromCache;
  }

  // During a fetch or on initial load, the loader data from the
  // WORKSPACE_ROOT_ROUTE is our best source of truth
  if (isFetching && workspaceFromRoute) {
    return workspaceFromRoute;
  }

  // Fallback to prevent a page crash
  if (!workspaceFromRoute) {
    Logger.error("Workspace could not load. Likely a dev-time HMR issue.");
    throw new Error("Workspace could not load");
  }

  return workspaceFromCache ?? workspaceFromRoute;
}
