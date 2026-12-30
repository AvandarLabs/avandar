import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, render } from "@testing-library/react";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { DATA_PAGE_ID } from "@/clients/dataPages/drafts/DataPageDraftClient/__tests__/DataPageDraftClientTestFixtures";
import { Route } from "@/routes/_auth/$workspaceSlug/dashboards/edit/$dataPageId";
import { Route as PublicRoute } from "@/routes/d/$slugOrId";
import { TestProviders } from "@/test-utils";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";

function _createWorkspaceBranch() {
  const root = createRootRouteWithContext<{
    user: User.T | undefined;
    queryClient: QueryClient;
  }>()();
  const auth = createRoute({
    getParentRoute: () => {
      return root;
    },
    id: "_auth",
  });
  const workspace = createRoute({
    getParentRoute: () => {
      return auth;
    },
    path: "$workspaceSlug",
  });
  return { root, auth, workspace };
}

function _createWorkspaceRoutes(
  workspace: ReturnType<typeof _createWorkspaceBranch>["workspace"],
) {
  const edit = createRoute({
    beforeLoad: (routeContext) => {
      const beforeLoad = Route.options.beforeLoad;
      return beforeLoad?.(createPartialDoubleForTest(routeContext));
    },
    loader: (routeContext) => {
      const loader = Route.options.loader;
      return typeof loader === "function"
        ? loader(createPartialDoubleForTest(routeContext))
        : undefined;
    },
    component: Route.options.component,
    gcTime: Route.options.gcTime,
    preload: Route.options.preload,
    getParentRoute: () => {
      return workspace;
    },
    path: "dashboards/edit/$dataPageId",
  });
  const listRoute = createRoute({
    getParentRoute: () => {
      return workspace;
    },
    path: "dashboards",
    component: () => {
      return <p>Dashboard list</p>;
    },
  });
  const preview = createRoute({
    getParentRoute: () => {
      return workspace;
    },
    path: "dashboards/preview/$dataPageId",
    component: () => {
      return <p>Viewer destination</p>;
    },
  });
  return [edit, listRoute, preview] as const;
}

function _createPublicRoute(
  root: ReturnType<typeof _createWorkspaceBranch>["root"],
) {
  const publicView = createRoute({
    loader: (routeContext) => {
      const loader = PublicRoute.options.loader;
      return typeof loader === "function"
        ? loader(createPartialDoubleForTest(routeContext))
        : undefined;
    },
    component: PublicRoute.options.component,
    getParentRoute: () => {
      return root;
    },
    path: "d/$slugOrId",
  });
  return publicView;
}

function _createTestRouter(
  options: Readonly<{
    publicViewer: boolean | undefined;
    queryClient: QueryClient;
    getUser: () => User.T;
  }>,
) {
  const { publicViewer, queryClient, getUser } = options;
  const { root, auth, workspace } = _createWorkspaceBranch();
  const [edit, listRoute, preview] = _createWorkspaceRoutes(workspace);
  const publicView = _createPublicRoute(root);
  const history = createMemoryHistory({ initialEntries: ["/acme/dashboards"] });
  const router = createRouter({
    routeTree: root.addChildren([
      auth.addChildren([workspace.addChildren([edit, listRoute, preview])]),
      publicView,
    ]),
    history,
    context: { user: publicViewer ? undefined : getUser(), queryClient },
    defaultErrorComponent: ({ error }) => {
      return <p>{error.message}</p>;
    },
  });
  return router;
}

/** Mounts the saved page route with the desired initial location and state. */
export async function openSavedPageWithUser(
  options: Readonly<{
    getUser: () => User.T;
    startInTitle?: true;
    publicViewer?: boolean;
    dataPageId?: DataPage.Id;
  }>,
): Promise<{
  router: ReturnType<typeof _createTestRouter>;
  queryClient: QueryClient;
}> {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const router = _createTestRouter({
    publicViewer: options.publicViewer,
    queryClient,
    getUser: options.getUser,
  });
  render(
    <TestProviders>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </TestProviders>,
  );
  await act(async () => {
    await router.navigate({
      to: options.publicViewer
        ? "/d/$slugOrId"
        : "/$workspaceSlug/dashboards/edit/$dataPageId",
      params: {
        workspaceSlug: "acme",
        dataPageId: options.dataPageId ?? DATA_PAGE_ID,
        slugOrId: DATA_PAGE_ID,
      },
      state: { startInTitle: options.startInTitle },
    });
  });
  return { router, queryClient };
}
