/** Route-adapter coverage for dashboard editor access. */
import { useState } from "react";
import {
  createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider,
} from "@tanstack/react-router";
import { render, screen, waitFor } from "@/test-utils";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  getByIdMock,
  canAccessResourceMock,
  freshCanAccessResourceMock,
  userClientWithCacheMock,
  userClientWithFetchQueryMock,
} = vi.hoisted(() => {
  return {
    getByIdMock: vi.fn(),
    canAccessResourceMock: vi.fn(),
    freshCanAccessResourceMock: vi.fn(),
    userClientWithCacheMock: vi.fn(),
    userClientWithFetchQueryMock: vi.fn(),
  };
});

vi.mock("@/clients/UserClient", () => {
  return {
    UserClient: {
      canAccessResource: freshCanAccessResourceMock,
      withCache: userClientWithCacheMock,
    },
  };
});

vi.mock("@/clients/dashboards/DashboardClient/DashboardClient", () => ({
  DashboardClient: { getById: getByIdMock },
}));

const { Route } = await import("./$dashboardId");

type BeforeLoadArgs = {
  context: { queryClient: QueryClient };
  params: { dashboardId: string; workspaceSlug: string };
};
type BeforeLoad = (args: BeforeLoadArgs) => Promise<void>;

const DASHBOARD_ID = "11111111-1111-4111-8111-111111111111";
const WORKSPACE_SLUG = "acme";

function _getBeforeLoad(): BeforeLoad {
  if (Route.options.beforeLoad === undefined) {
    throw new Error("The dashboard editor route must define beforeLoad.");
  }

  return Route.options.beforeLoad as BeforeLoad;
}

function _createBeforeLoadArgs(): BeforeLoadArgs {
  return {
    context: { queryClient: new QueryClient() },
    params: { dashboardId: DASHBOARD_ID, workspaceSlug: WORKSPACE_SLUG },
  };
}

beforeEach(() => {
  userClientWithCacheMock.mockReturnValue({
    withFetchQuery: userClientWithFetchQueryMock,
  });
  userClientWithFetchQueryMock.mockReturnValue({
    canAccessResource: canAccessResourceMock,
  });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("/$workspaceSlug/dashboards/edit/$dashboardId", () => {
  it("redirects a viewer-role user to the authenticated preview", async () => {
    canAccessResourceMock.mockResolvedValue(false);
    freshCanAccessResourceMock.mockResolvedValue(false);

    await expect(
      _getBeforeLoad()(_createBeforeLoadArgs()),
    ).rejects.toMatchObject({
      options: {
        params: { dashboardId: DASHBOARD_ID, workspaceSlug: WORKSPACE_SLUG },
        replace: true,
        to: "/$workspaceSlug/dashboards/preview/$dashboardId",
      },
    });
    expect(freshCanAccessResourceMock).toHaveBeenCalledWith({
      resourceId: DASHBOARD_ID,
      resourceType: "dashboard",
      minRole: "editor",
    });
  });

  it("keeps an editor-role user on the editor route", async () => {
    canAccessResourceMock.mockResolvedValue(true);
    freshCanAccessResourceMock.mockResolvedValue(true);

    await expect(
      _getBeforeLoad()(_createBeforeLoadArgs()),
    ).resolves.toBeUndefined();
  });

  it("checks current editor access without reusing a cached permission", async () => {
    canAccessResourceMock.mockResolvedValue(true);
    freshCanAccessResourceMock.mockResolvedValue(false);

    await expect(
      _getBeforeLoad()(_createBeforeLoadArgs()),
    ).rejects.toMatchObject({
      options: {
        to: "/$workspaceSlug/dashboards/preview/$dashboardId",
      },
    });
    expect(freshCanAccessResourceMock).toHaveBeenCalledWith({
      resourceId: DASHBOARD_ID,
      resourceType: "dashboard",
      minRole: "editor",
    });
    expect(userClientWithCacheMock).not.toHaveBeenCalled();
  });
});

function _renderRealEditRoute(preload: boolean) {
  const root = createRootRoute({ component: Outlet });
  const list = createRoute({
    getParentRoute: () => root,
    path: "/$workspaceSlug/dashboards",
    component: () => <div>List</div>,
  });
  const preview = createRoute({
    getParentRoute: () => root,
    path: "/$workspaceSlug/dashboards/preview/$dashboardId",
    component: () => <div data-testid="preview-route">Preview</div>,
  });
  const edit = createRoute({
    getParentRoute: () => root,
    path: "/$workspaceSlug/dashboards/edit/$dashboardId",
    beforeLoad: Route.options.beforeLoad,
    loader: Route.options.loader,
    gcTime: Route.options.gcTime,
    component: function SeedOnceEditorProbe() {
      const { dashboard } = edit.useLoaderData();
      const [count] = useState(
        () => (dashboard.config as { content: unknown[] }).content.length,
      );
      return <div data-testid="seeded-block-count">{count}</div>;
    },
  });
  const router = createRouter({
    routeTree: root.addChildren([list, preview, edit]),
    defaultPreload: "intent",
    history: createMemoryHistory({
      initialEntries: [preload ? "/acme/dashboards" : `/acme/dashboards/edit/${DASHBOARD_ID}`],
    }),
  });
  render(<RouterProvider router={router} />);
  return router;
}

it.each([false, true])("loads current dashboard blocks when returning to the editor (preloaded before entry: %s)", async (preload) => {
  freshCanAccessResourceMock.mockResolvedValue(true);
  let storedDashboard = { config: { content: [] as { id: string }[] } };
  getByIdMock.mockImplementation(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
    return storedDashboard;
  });
  const router = _renderRealEditRoute(preload);
  const params = { workspaceSlug: WORKSPACE_SLUG, dashboardId: DASHBOARD_ID };
  if (preload) {
    await router.preloadRoute({ to: "/$workspaceSlug/dashboards/edit/$dashboardId", params });
    await router.navigate({ to: "/$workspaceSlug/dashboards/edit/$dashboardId", params });
  }
  expect(await screen.findByTestId("seeded-block-count")).toHaveTextContent("0");
  storedDashboard = { config: { content: [{ id: "a" }, { id: "b" }] } };
  await router.navigate({ to: "/$workspaceSlug/dashboards/preview/$dashboardId", params });
  await screen.findByTestId("preview-route");
  await router.navigate({ to: "/$workspaceSlug/dashboards/edit/$dashboardId", params });
  await waitFor(() => expect(screen.getByTestId("seeded-block-count")).toHaveTextContent("2"));
});
