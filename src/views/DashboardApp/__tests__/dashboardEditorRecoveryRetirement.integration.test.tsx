import "./DashboardEditorReentry.setup";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor } from "@/test-utils";
import { DashboardSaveQueue } from "@/views/DashboardApp/DashboardEditorView/DashboardSaveQueue/DashboardSaveQueue";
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
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";

afterEach(() => {
  DashboardSaveQueue.resetDashboardSaveQueuesForTest();
  vi.resetAllMocks();
});
beforeEach(() => {
  DashboardSaveQueue.resetDashboardSaveQueuesForTest();
});

function _pending(
  store: ReturnType<typeof createReentryStore>,
): ReturnType<typeof DashboardSaveQueue.getLatestPendingDashboardSnapshot> {
  return DashboardSaveQueue.getLatestPendingDashboardSnapshot({
    workspaceId: store.read().workspaceId,
    dashboardId: DASHBOARD_ID,
  });
}

async function _reopenFailedDraft(): Promise<{
  store: ReturnType<typeof createReentryStore>;
  router: Awaited<ReturnType<typeof _render>>;
  loaded: ReturnType<typeof createReentryDeferred<Dashboard.T>>;
}> {
  const store = createReentryStore();
  const router = await _render();
  _click("Rename");
  _click("Save");
  await _wait({ store, count: 1 });
  await act(async () => {
    store.pending[0]!.reject(new Error("Temporary failure"));
    await DashboardSaveQueue.waitForPendingDashboardSaves(DASHBOARD_ID);
  });
  await _leave(router);
  const loaded = createReentryDeferred<ReturnType<typeof store.read>>();
  getById.mockImplementationOnce(() => {
    return loaded.promise;
  });
  await _reenter(router);
  await waitFor(() => {
    expect(getById).toHaveReturnedWith(loaded.promise);
  });
  expect(screen.getByTestId("title")).toHaveTextContent("Editor title");
  expect(screen.getByTestId("unsaved")).toHaveTextContent("true");
  store.addExternalBlock();
  return { store, router, loaded };
}

function _expectCopyableDraft(): void {
  expect(screen.getByTestId("title")).toHaveTextContent("Editor title");
  expect(screen.getByTestId("content-count")).toHaveTextContent("0");
  expect(screen.getByTestId("unsaved")).toHaveTextContent("true");
}

describe("dashboard recovery retirement through the edit route", () => {
  it.each(["after conflict", "during retry"])(
    "keeps an explicitly retried recovery draft copyable when V1 arrives %s",
    async (delivery) => {
      const { store, router, loaded } = await _reopenFailedDraft();
      _click("Save");
      await _wait({ store, count: 2 });
      if (delivery === "after conflict") {
        await _settle({ store, index: 1 });
      }
      await act(async () => {
        loaded.resolve(store.read());
        await router.load();
      });
      _expectCopyableDraft();
      if (delivery === "during retry") {
        await _settle({ store, index: 1 });
      }
      _expectCopyableDraft();
      expect(notifyError).toHaveBeenLastCalledWith(
        expect.stringContaining("Copy your changes"),
      );
      expect(_pending(store)).toBeUndefined();
      await _leave(router);
      await _reenter(router);
      expect(screen.getByTestId("title")).toHaveTextContent("Initial");
      expect(screen.getByTestId("content-count")).toHaveTextContent("1");
      expect(screen.getByTestId("unsaved")).toHaveTextContent("false");
      expect((store.read().config as AvaPageData).content[0]?.props.id).toBe(
        "block-A",
      );
    },
  );

  it("replaces a provisional recovery with newer V1 when no Save was attempted", async () => {
    const { store, router, loaded } = await _reopenFailedDraft();
    await act(async () => {
      loaded.resolve(store.read());
      await router.load();
    });
    expect(screen.getByTestId("title")).toHaveTextContent("Initial");
    expect(screen.getByTestId("content-count")).toHaveTextContent("1");
    expect(screen.getByTestId("unsaved")).toHaveTextContent("false");
    expect(_pending(store)).toBeUndefined();
  });

  it("keeps a reopened pending draft copyable when its prior-visit save conflicts", async () => {
    const store = createReentryStore();
    const router = await _render();
    _click("Rename");
    _click("Save");
    await _wait({ store, count: 1 });
    await _leave(router);
    await _reenter(router);
    store.addExternalBlock();
    await act(async () => {
      store.pending[0]!.resolve(store.read());
      await DashboardSaveQueue.waitForPendingDashboardSaves(DASHBOARD_ID);
      await router.load();
    });
    _expectCopyableDraft();
    expect(_pending(store)).toBeUndefined();
    expect(notifyError).toHaveBeenLastCalledWith(
      expect.stringContaining("Copy your changes"),
    );
  });

  it("retires a failed draft when a strictly newer loaded row supplies an independent block", async () => {
    const store = createReentryStore();
    const router = await _render();
    _click("Rename");
    _click("Save");
    await _wait({ store, count: 1 });
    await act(async () => {
      store.pending[0]!.reject(new Error("Temporary failure"));
      await DashboardSaveQueue.waitForPendingDashboardSaves(DASHBOARD_ID);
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
      await DashboardSaveQueue.waitForPendingDashboardSaves(DASHBOARD_ID);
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
      await DashboardSaveQueue.waitForPendingDashboardSaves(DASHBOARD_ID);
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
