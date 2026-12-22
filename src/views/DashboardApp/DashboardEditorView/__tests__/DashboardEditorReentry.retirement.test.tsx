import "./DashboardEditorReentry.setup";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor } from "@/test-utils";
import {
  getLatestPendingDashboardSnapshot,
  resetDashboardSaveQueuesForTest,
  waitForPendingDashboardSaves,
} from "@/views/DashboardApp/DashboardEditorView/dashboardSaveQueue";
import {
  createReentryDeferred,
  createReentryStore,
  DASHBOARD_ID,
  getById,
  notifyError,
} from "./DashboardEditorReentry.fixtures";
import {
  clickReentryAction as _click,
  leaveReentryRoute as _leave,
  reenterReentryRoute as _reenter,
  renderReentryRoute as _render,
  settleReentrySave as _settle,
  waitForReentrySave as _wait,
} from "./DashboardEditorReentryRouter.fixtures";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";

afterEach(() => {
  resetDashboardSaveQueuesForTest();
  vi.resetAllMocks();
});
beforeEach(() => {
  resetDashboardSaveQueuesForTest();
});

function _pending(store: ReturnType<typeof createReentryStore>) {
  return getLatestPendingDashboardSnapshot({
    workspaceId: store.read().workspaceId,
    dashboardId: DASHBOARD_ID,
  });
}

describe("dashboard recovery retirement through the edit route", () => {
  it("retires a failed draft when a strictly newer loaded row supplies an independent block", async () => {
    const store = createReentryStore();
    const router = await _render();
    _click("Rename");
    _click("Save");
    await _wait({ store, count: 1 });
    await act(async () => {
      store.pending[0]!.reject(new Error("Temporary failure"));
      await waitForPendingDashboardSaves(DASHBOARD_ID);
    });
    await _leave(router);
    store.addExternalBlock();
    await _reenter(router);
    expect(screen.getByTestId("title")).toHaveTextContent("Initial");
    expect(screen.getByTestId("content-count")).toHaveTextContent("1");
    expect(screen.getByTestId("unsaved")).toHaveTextContent("false");
    await waitFor(() => {
      expect(_pending(store)).toBeUndefined();
    });
    _click("Rename");
    _click("Save");
    await _wait({ store, count: 2 });
    await _settle({ store, index: 1 });
    expect((store.read().config as AvaPageData).content[0]?.props.id).toBe(
      "block-A",
    );
    expect(store.read().name).toBe("Editor title");
    await _leave(router);
    await _reenter(router);
    expect(screen.getByTestId("unsaved")).toHaveTextContent("false");
    expect(screen.getByTestId("content-count")).toHaveTextContent("1");
  });

  it("retires an earlier transient recovery record when its retry settles as a conflict", async () => {
    const store = createReentryStore();
    const router = await _render();
    _click("Rename");
    _click("Save");
    await _wait({ store, count: 1 });
    await act(async () => {
      store.pending[0]!.reject(new Error("Temporary failure"));
      await waitForPendingDashboardSaves(DASHBOARD_ID);
    });
    store.addExternalBlock();
    _click("Save");
    await _wait({ store, count: 2 });
    await _settle({ store, index: 1 });
    expect(notifyError).toHaveBeenLastCalledWith(
      expect.stringContaining("Copy your changes"),
    );
    expect(screen.getByTestId("unsaved")).toHaveTextContent("true");
    await waitFor(() => {
      expect(_pending(store)).toBeUndefined();
    });
    await _leave(router);
    await _reenter(router);
    expect(screen.getByTestId("title")).toHaveTextContent("Initial");
    expect(screen.getByTestId("content-count")).toHaveTextContent("1");
    expect(screen.getByTestId("unsaved")).toHaveTextContent("false");
    expect(store.read().name).toBe("Initial");
  });
  it("keeps real edits over a proposed recovery seed until a newer row wins on the next reopen", async () => {
    const store = createReentryStore();
    const router = await _render();
    _click("Rename");
    _click("Save");
    await _wait({ store, count: 1 });
    await act(async () => {
      store.pending[0]!.reject(new Error("Temporary failure"));
      await waitForPendingDashboardSaves(DASHBOARD_ID);
    });
    await _leave(router);
    store.addExternalBlock();
    const loaded = createReentryDeferred<ReturnType<typeof store.read>>();
    getById.mockImplementationOnce(() => {
      return loaded.promise;
    });
    await _reenter(router);
    expect(screen.getByTestId("title")).toHaveTextContent("Editor title");
    _click("Add block");
    await act(async () => {
      loaded.resolve(store.read());
      await router.load();
    });
    expect(screen.getByTestId("title")).toHaveTextContent("Editor title");
    expect(screen.getByTestId("unsaved")).toHaveTextContent("true");
    expect(_pending(store)?.data.root.props?.title).toBe("Editor title");
    await _leave(router);
    await _reenter(router);
    expect(screen.getByTestId("title")).toHaveTextContent("Initial");
    expect(screen.getByTestId("content-count")).toHaveTextContent("1");
    expect(screen.getByTestId("unsaved")).toHaveTextContent("false");
    await waitFor(() => {
      expect(_pending(store)).toBeUndefined();
    });
    _click("Rename");
    _click("Save");
    await _wait({ store, count: 2 });
    await _settle({ store, index: 1 });
    expect(store.read().name).toBe("Editor title");
    expect((store.read().config as AvaPageData).content[0]?.props.id).toBe(
      "block-A",
    );
  });
});
