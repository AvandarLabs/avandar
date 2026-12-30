import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { expect } from "vitest";
import { Route as EditorRoute } from "@/routes/_auth/$workspaceSlug/dashboards/edit/$dashboardId";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { DashboardEditorStateManager } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import { DashboardSaveQueue } from "@/views/DashboardApp/DashboardEditorView/DashboardSaveQueue/DashboardSaveQueue";
import { EDIT_PATH } from "./DashboardEditorReentry.fixtures";
import { DashboardEditorReentryRouterShell } from "./DashboardEditorReentryRouterShell";
import type { createReentryStore } from "./DashboardEditorReentry.fixtures";

function _createReentryRouteTree() {
  const rootRoute = createRootRoute({
    component: DashboardEditorReentryRouterShell,
  });
  const authRoute = createRoute({
    getParentRoute: () => {
      return rootRoute;
    },
    id: "_auth",
  });
  // The test supplies the parent/path wiring normally added by the generator.
  const editRoute = EditorRoute.update({
    getParentRoute: () => {
      return authRoute;
    },
    path: "$workspaceSlug/dashboards/edit/$dashboardId",
    staleTime: 0,
    gcTime: Infinity,
  } as Parameters<typeof EditorRoute.update>[0]);
  const awayRoute = createRoute({
    getParentRoute: () => {
      return rootRoute;
    },
    path: "/away",
    component: () => {
      return <div>Away</div>;
    },
  });
  return rootRoute.addChildren([authRoute.addChildren([editRoute]), awayRoute]);
}

function _createReentryRouter() {
  return createRouter({
    routeTree: _createReentryRouteTree(),
    history: createMemoryHistory({ initialEntries: [EDIT_PATH] }),
    defaultPendingMs: Infinity,
  });
}

/** Opens the real dashboard edit route against the controlled row store. */
export async function renderReentryRoute(): Promise<
  ReturnType<typeof _createReentryRouter>
> {
  const router = _createReentryRouter();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DashboardEditorStateManager.Provider>
        <RouterProvider router={router} />
      </DashboardEditorStateManager.Provider>
    </QueryClientProvider>,
  );
  await screen.findByRole("button", { name: "Save" });
  return router;
}

/** Navigates out of the dashboard editor, running its effect cleanup. */
export async function leaveReentryRoute(
  router: Awaited<ReturnType<typeof renderReentryRoute>>,
): Promise<void> {
  act(() => {
    return router.history.push("/away");
  });
  await screen.findByText("Away");
}

/** Reopens the cached editor route while a fresh loader read can settle. */
export async function reenterReentryRoute(
  router: Awaited<ReturnType<typeof renderReentryRoute>>,
): Promise<void> {
  act(() => {
    return router.history.push(EDIT_PATH);
  });
  await screen.findByRole("button", { name: "Save" });
}

/** Clicks one of the regression editor's draft or persistence controls. */
export function clickReentryAction(name: string): void {
  fireEvent.click(screen.getByRole("button", { name }));
}

/** Waits until the editor has reached a numbered conditional commit. */
export async function waitForReentrySave(options: {
  store: ReturnType<typeof createReentryStore>;
  count: number;
}): Promise<void> {
  await waitFor(() => {
    expect(options.store.pending).toHaveLength(options.count);
  });
}

/** Settles one conditional commit and waits for all queued writes. */
export async function settleReentrySave(options: {
  store: ReturnType<typeof createReentryStore>;
  index: number;
}): Promise<void> {
  await act(async () => {
    options.store.pending[options.index]!.resolve(options.store.read());
    await DashboardSaveQueue.waitForPendingDashboardSaves(
      options.store.read().id,
    );
  });
}
