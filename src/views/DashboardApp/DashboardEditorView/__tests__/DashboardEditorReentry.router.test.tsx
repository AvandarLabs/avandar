import "./DashboardEditorReentry.setup";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
  useRouterState,
} from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Route as EditorRoute } from "@/routes/_auth/$workspaceSlug/dashboards/edit/$dashboardId";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { DashboardEditBridge } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridge";
import { DashboardEditorStateManager } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import {
  resetDashboardSaveQueuesForTest,
  trackDashboardWrite,
  waitForPendingDashboardSaves,
} from "@/views/DashboardApp/DashboardEditorView/dashboardSaveQueue";
import {
  createReentryDeferred as _deferred,
  createReentryStore as _store,
  DASHBOARD_ID,
  EDIT_PATH,
  getById,
  saveIfUnchangedAsync,
  notifyError,
  notifySuccess,
} from "./DashboardEditorReentry.fixtures";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { ReactElement } from "react";

function RouterShell(): ReactElement {
  const pathname = useRouterState({
    select: (state) => {
      return state.location.pathname;
    },
  });
  return (
    <DashboardEditBridge pathname={pathname}>
      <Outlet />
    </DashboardEditBridge>
  );
}

async function _renderRoute() {
  const rootRoute = createRootRoute({ component: RouterShell });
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
  const router = createRouter({
    routeTree: rootRoute.addChildren([
      authRoute.addChildren([editRoute]),
      awayRoute,
    ]),
    history: createMemoryHistory({ initialEntries: [EDIT_PATH] }),
    defaultPendingMs: Infinity,
  });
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

async function _leave(
  router: Awaited<ReturnType<typeof _renderRoute>>,
): Promise<void> {
  act(() => {
    return router.history.push("/away");
  });
  await screen.findByText("Away");
}

async function _reenter(
  router: Awaited<ReturnType<typeof _renderRoute>>,
): Promise<void> {
  act(() => {
    return router.history.push(EDIT_PATH);
  });
  await screen.findByRole("button", { name: "Save" });
}

beforeEach(() => {
  return resetDashboardSaveQueuesForTest();
});
afterEach(() => {
  resetDashboardSaveQueuesForTest();
  vi.resetAllMocks();
});

describe("dashboard editor reentry through the edit route", () => {
  it("keeps an independent block when another writer commits during the editor save", async () => {
    const store = _store();
    await _renderRoute();
    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      return expect(store.pending).toHaveLength(1);
    });
    // This writer bypasses every editor/card queue and local lock.
    store.addExternalBlock();
    await act(async () => {
      store.pending[0]!.resolve(store.read());
      await waitForPendingDashboardSaves(DASHBOARD_ID);
    });
    expect((store.read().config as AvaPageData).content[0]?.props.id).toBe("block-A");
    expect(store.read().name).toBe("Initial");
    expect(screen.getByTestId("title")).toHaveTextContent("Editor title");
    expect(screen.getByTestId("unsaved")).toHaveTextContent("true");
    expect(notifyError).toHaveBeenCalledWith(expect.stringContaining("Copy your changes"));
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it("reseeds a clean cached editor when the row arrives after a tracked card write", async () => {
    const store = _store();
    const router = await _renderRoute();
    await _leave(router);
    const card = _deferred<void>();
    const tracked = trackDashboardWrite({
      dashboardId: DASHBOARD_ID,
      work: card.promise,
    });
    await _reenter(router);
    expect(screen.getByTestId("content-count")).toHaveTextContent("0");
    await act(async () => {
      store.addExternalBlock();
      card.resolve();
      await tracked;
      await router.load();
    });
    await waitFor(() => {
      return expect(screen.getByTestId("content-count")).toHaveTextContent("1");
    });
    expect(screen.getByTestId("unsaved")).toHaveTextContent("false");
    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      return expect(store.pending).toHaveLength(1);
    });
    await act(async () => {
      store.pending[0]!.resolve(store.read());
      await waitForPendingDashboardSaves(DASHBOARD_ID);
    });
    expect((store.read().config as AvaPageData).content[0]?.props.id).toBe(
      "block-A",
    );
    expect(store.read().name).toBe("Editor title");
  });

  it("keeps a dirty cached draft and surfaces a conflict after a delayed newer row arrives", async () => {
    const store = _store();
    const router = await _renderRoute();
    await _leave(router);
    store.addExternalBlock();
    const delayedRead = _deferred<Dashboard.T>();
    getById.mockImplementationOnce(() => {
      return delayedRead.promise;
    });
    await _reenter(router);
    expect(screen.getByTestId("content-count")).toHaveTextContent("0");
    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    await act(async () => {
      delayedRead.resolve(store.read());
      await router.load();
    });
    expect(screen.getByTestId("content-count")).toHaveTextContent("0");
    expect(screen.getByTestId("title")).toHaveTextContent("Editor title");
    expect(screen.getByTestId("unsaved")).toHaveTextContent("true");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(
        store.pending.length + notifyError.mock.calls.length,
      ).toBeGreaterThan(0);
    });
    await act(async () => {
      store.pending[0]!.resolve(store.read());
      await waitForPendingDashboardSaves(DASHBOARD_ID);
    });
    expect(saveIfUnchangedAsync).toHaveBeenCalledTimes(1);
    expect(notifyError).toHaveBeenCalled();
    expect(screen.getByTestId("unsaved")).toHaveTextContent("true");
    expect((store.read().config as AvaPageData).content[0]?.props.id).toBe(
      "block-A",
    );
  });

  it("keeps an optimistic reopened snapshot unsaved after failure and retries its title and block", async () => {
    const store = _store();
    const router = await _renderRoute();
    fireEvent.click(screen.getByRole("button", { name: "Add block" }));
    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      return expect(store.pending).toHaveLength(1);
    });
    await _leave(router);
    await _reenter(router);
    expect(screen.getByTestId("content-count")).toHaveTextContent("1");
    expect(screen.getByTestId("title")).toHaveTextContent("Editor title");
    await act(async () => {
      store.pending[0]!.reject(new Error("Original save failed"));
      await waitForPendingDashboardSaves(DASHBOARD_ID);
      await router.load();
    });
    expect(screen.getByTestId("unsaved")).toHaveTextContent("true");
    await _leave(router);
    await _reenter(router);
    expect(screen.getByTestId("unsaved")).toHaveTextContent("true");
    expect(screen.getByTestId("title")).toHaveTextContent("Editor title");
    expect(screen.getByTestId("content-count")).toHaveTextContent("1");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      return expect(store.pending).toHaveLength(2);
    });
    await act(async () => {
      store.pending[1]!.resolve(store.read());
      await waitForPendingDashboardSaves(DASHBOARD_ID);
    });
    expect(store.read().name).toBe("Editor title");
    expect((store.read().config as AvaPageData).content[0]?.props.id).toBe(
      "block-A",
    );
    expect(screen.getByTestId("unsaved")).toHaveTextContent("false");
  });

  it.each([false, true])(
    "clears a reopened snapshot only when its confirmed save still matches the draft, newer edit=%s",
    async (hasNewerEdit) => {
      const store = _store();
      const router = await _renderRoute();
      fireEvent.click(screen.getByRole("button", { name: "Add block" }));
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
      await waitFor(() => {
        return expect(store.pending).toHaveLength(1);
      });
      await _leave(router);
      await _reenter(router);
      expect(screen.getByTestId("unsaved")).toHaveTextContent("true");
      if (hasNewerEdit) {
        fireEvent.click(screen.getByRole("button", { name: "Rename" }));
      }
      await act(async () => {
        store.pending[0]!.resolve(store.read());
        await waitForPendingDashboardSaves(DASHBOARD_ID);
        await router.load();
      });
      expect(screen.getByTestId("unsaved")).toHaveTextContent(
        String(hasNewerEdit),
      );
      expect(screen.getByTestId("content-count")).toHaveTextContent("1");
      expect(screen.getByTestId("title")).toHaveTextContent(
        hasNewerEdit ? "Editor title" : "Initial",
      );
      expect(store.read().name).toBe("Initial");
      if (hasNewerEdit) {
        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        await waitFor(() => {
          return expect(store.pending).toHaveLength(2);
        });
        await act(async () => {
          store.pending[1]!.resolve(store.read());
          await waitForPendingDashboardSaves(DASHBOARD_ID);
        });
        expect(store.read().name).toBe("Editor title");
        expect(screen.getByTestId("unsaved")).toHaveTextContent("false");
      }
      expect((store.read().config as AvaPageData).content[0]?.props.id).toBe(
        "block-A",
      );
    },
  );
});
