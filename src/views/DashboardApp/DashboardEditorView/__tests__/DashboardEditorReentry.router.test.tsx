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
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { Route as EditorRoute } from "@/routes/_auth/$workspaceSlug/dashboards/edit/$dashboardId";
import { DashboardEditBridge } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridge";
import { DashboardEditorStateManager } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import {
  resetDashboardSaveQueuesForTest,
  trackDashboardWrite,
  waitForPendingDashboardSaves,
} from "@/views/DashboardApp/DashboardEditorView/dashboardSaveQueue";
import { DashboardEditorTestFixtures } from "./DashboardEditorTestFixtures";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { DashboardEditorViewState } from "@/views/DashboardApp/DashboardEditorView/DashboardEditorView";
import type { QueuedDashboardSave } from "@/views/DashboardApp/DashboardEditorView/dashboardSaveQueue";
import type { ReactElement } from "react";

const { getById, saveAsync, notifyError } = vi.hoisted(() => {
  return { getById: vi.fn(), saveAsync: vi.fn(), notifyError: vi.fn() };
});

vi.mock("@/clients/dashboards/DashboardClient/DashboardClient", () => {
  return {
    DashboardClient: {
      getById,
      useUpdate: () => [{ async: saveAsync }, false],
      QueryKeys: {
        getAll: () => ["dashboards"],
        getById: ({ id }: { id: string }) => ["dashboards", id],
      },
    },
  };
});
vi.mock("@/clients/UserClient", () => {
  return { UserClient: { canAccessResource: async () => true } };
});
vi.mock("@/hooks/permissions/useUserAppRoles/useUserAppRoles", () => {
  return { useUserAppRoles: () => [{ dashboards: "editor" }, false] };
});
vi.mock("@/utils/notifications/notify", () => {
  return { notifyError, notifySuccess: () => {} };
});
vi.mock("@puckeditor/core/puck.css", () => ({}));
vi.mock(
  "@/views/DashboardApp/AvaPage/utils/DashboardColumnBindingPreparation/DashboardColumnBindingPreparation",
  () => ({
    DashboardColumnBindingPreparation: {
      prepareDocument: async ({ data }: { data: AvaPageData }) => data,
    },
  }),
);
vi.mock(
  "@/views/DashboardApp/DashboardEditorView/useDashboardPuckConfig/useDashboardPuckConfig",
  () => ({
    useDashboardPuckConfig: () => ({}),
    getDashboardTitleFromPuckData: (data: AvaPageData) => data.root.props.title,
  }),
);
vi.mock(
  "@/views/DashboardApp/AvaPage/utils/getAvaPageMetadataFromDashboard/getAvaPageMetadataFromDashboard",
  () => ({ getAvaPageMetadataFromDashboard: () => ({}) }),
);
vi.mock("@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData", () => ({
  upgradeAvaPageData: <T,>(data: T) => data,
}));
vi.mock(
  "@/views/DashboardApp/AvaPage/migrations/getVersionFromAvaPageData",
  () => ({ getVersionFromAvaPageData: () => 1 }),
);
vi.mock(
  "@/views/DashboardApp/DashboardEditorView/DashboardEditorContent",
  () => ({
    DashboardEditorContent: ({ state }: { state: DashboardEditorViewState }) => {
      const data = state.editorData ?? state.initialEditorData;
      return (
        <div>
          <div data-testid="content-count">{data.content.length}</div>
          <div data-testid="title">{data.root.props.title}</div>
          <div data-testid="unsaved">{String(state.hasUnsavedChanges)}</div>
          <button type="button" onClick={() => {
            state.dispatch.updateEditorData({
              ...data,
              content: [...data.content, {
                type: "HeadingBlock",
                props: { id: "block-A", text: "A", level: 2, align: "left" },
              }],
            });
          }}>Add block</button>
          <button type="button" onClick={() => {
            state.dispatch.updateEditorData({
              ...data,
              root: { ...data.root, props: { ...data.root.props, title: "Editor title" } },
            });
          }}>Rename</button>
          <button type="button" onClick={() => state.onSave(data)}>Save</button>
        </div>
      );
    },
  }),
);

const DASHBOARD_ID = "22222222-2222-4222-8222-222222222222" as Dashboard.Id;
const EDIT_PATH = `/test-workspace/dashboards/edit/${DASHBOARD_ID}`;

function _deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((settle, fail) => {
    resolve = settle;
    reject = fail;
  });
  return { promise, resolve, reject };
}

function _store() {
  let revision = 0;
  let row = {
    ...DashboardEditorTestFixtures._makeDashboard(),
    id: DASHBOARD_ID,
    name: "Initial",
    config: { root: { props: { title: "Initial" } }, content: [] },
    updatedAt: "2026-12-21T00:00:00.000001Z",
  } as Dashboard.T;
  const pending: Array<ReturnType<typeof _deferred<Dashboard.T>>> = [];
  const read = () => structuredClone(row);
  const write = (data: { name?: string; config?: Dashboard.T["config"] }) => {
    revision += 1;
    row = {
      ...row,
      ...data,
      updatedAt: `2026-12-21T00:00:00.${String(revision + 1).padStart(6, "0")}Z`,
    };
    return read();
  };
  getById.mockImplementation(async () => read());
  saveAsync.mockImplementation((args: Parameters<QueuedDashboardSave["saveAsync"]>[0]) => {
    const deferred = _deferred<Dashboard.T>();
    pending.push(deferred);
    return deferred.promise.then(() => write(args.data));
  });
  const addExternalBlock = () => {
    const data = read().config as AvaPageData;
    return write({
      config: {
        ...data,
        content: [{ type: "HeadingBlock", props: { id: "block-A", text: "A", level: 2, align: "left" } }],
      } as Dashboard.T["config"],
    });
  };
  return { read, pending, addExternalBlock };
}

function RouterShell(): ReactElement {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  return <DashboardEditBridge pathname={pathname}><Outlet /></DashboardEditBridge>;
}

async function _renderRoute() {
  const rootRoute = createRootRoute({ component: RouterShell });
  const authRoute = createRoute({ getParentRoute: () => rootRoute, id: "_auth" });
  // The test supplies the parent/path wiring normally added by the generator.
  const editRoute = EditorRoute.update({
    getParentRoute: () => authRoute,
    path: "$workspaceSlug/dashboards/edit/$dashboardId",
    staleTime: 0,
    gcTime: Infinity,
  } as Parameters<typeof EditorRoute.update>[0]);
  const awayRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/away",
    component: () => <div>Away</div>,
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([authRoute.addChildren([editRoute]), awayRoute]),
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

async function _leave(router: Awaited<ReturnType<typeof _renderRoute>>): Promise<void> {
  act(() => router.history.push("/away"));
  await screen.findByText("Away");
}

async function _reenter(router: Awaited<ReturnType<typeof _renderRoute>>): Promise<void> {
  act(() => router.history.push(EDIT_PATH));
  await screen.findByRole("button", { name: "Save" });
}

beforeEach(() => resetDashboardSaveQueuesForTest());
afterEach(() => {
  resetDashboardSaveQueuesForTest();
  vi.resetAllMocks();
});

describe("dashboard editor reentry through the edit route", () => {
  it("reseeds a clean cached editor when the row arrives after a tracked card write", async () => {
    const store = _store();
    const router = await _renderRoute();
    await _leave(router);
    const card = _deferred<void>();
    const tracked = trackDashboardWrite({ dashboardId: DASHBOARD_ID, work: card.promise });
    await _reenter(router);
    expect(screen.getByTestId("content-count")).toHaveTextContent("0");
    await act(async () => {
      store.addExternalBlock();
      card.resolve();
      await tracked;
      await router.load();
    });
    await waitFor(() => expect(screen.getByTestId("content-count")).toHaveTextContent("1"));
    expect(screen.getByTestId("unsaved")).toHaveTextContent("false");
    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(store.pending).toHaveLength(1));
    await act(async () => {
      store.pending[0]!.resolve(store.read());
      await waitForPendingDashboardSaves(DASHBOARD_ID);
    });
    expect((store.read().config as AvaPageData).content[0]?.props.id).toBe("block-A");
    expect(store.read().name).toBe("Editor title");
  });

  it("keeps a dirty cached draft and surfaces a conflict after a delayed newer row arrives", async () => {
    const store = _store();
    const router = await _renderRoute();
    await _leave(router);
    store.addExternalBlock();
    const delayedRead = _deferred<Dashboard.T>();
    getById.mockImplementationOnce(() => delayedRead.promise);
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
      expect(saveAsync.mock.calls.length + notifyError.mock.calls.length).toBeGreaterThan(0);
    });
    expect(saveAsync).not.toHaveBeenCalled();
    expect(notifyError).toHaveBeenCalled();
    expect(screen.getByTestId("unsaved")).toHaveTextContent("true");
    expect((store.read().config as AvaPageData).content[0]?.props.id).toBe("block-A");
  });

  it("keeps an optimistic reopened snapshot unsaved after failure and retries its title and block", async () => {
    const store = _store();
    const router = await _renderRoute();
    fireEvent.click(screen.getByRole("button", { name: "Add block" }));
    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(store.pending).toHaveLength(1));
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
    await waitFor(() => expect(store.pending).toHaveLength(2));
    await act(async () => {
      store.pending[1]!.resolve(store.read());
      await waitForPendingDashboardSaves(DASHBOARD_ID);
    });
    expect(store.read().name).toBe("Editor title");
    expect((store.read().config as AvaPageData).content[0]?.props.id).toBe("block-A");
    expect(screen.getByTestId("unsaved")).toHaveTextContent("false");
  });

  it.each([false, true])(
    "clears a reopened snapshot only when its confirmed save still matches the draft, newer edit=%s",
    async (hasNewerEdit) => {
      const store = _store();
      const router = await _renderRoute();
      fireEvent.click(screen.getByRole("button", { name: "Add block" }));
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
      await waitFor(() => expect(store.pending).toHaveLength(1));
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
      expect(screen.getByTestId("unsaved")).toHaveTextContent(String(hasNewerEdit));
      expect(screen.getByTestId("content-count")).toHaveTextContent("1");
      expect(screen.getByTestId("title")).toHaveTextContent(
        hasNewerEdit ? "Editor title" : "Initial",
      );
      expect(store.read().name).toBe("Initial");
      if (hasNewerEdit) {
        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        await waitFor(() => expect(store.pending).toHaveLength(2));
        await act(async () => {
          store.pending[1]!.resolve(store.read());
          await waitForPendingDashboardSaves(DASHBOARD_ID);
        });
        expect(store.read().name).toBe("Editor title");
        expect(screen.getByTestId("unsaved")).toHaveTextContent("false");
      }
      expect((store.read().config as AvaPageData).content[0]?.props.id).toBe("block-A");
    },
  );
});
