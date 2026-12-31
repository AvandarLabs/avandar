import "./DashboardEditorReentry.setup";
import { prop } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor } from "@/test-utils";
import { DashboardSaveQueue } from "@/views/DashboardApp/DashboardEditorView/DashboardSaveQueue/DashboardSaveQueue";
import {
  createReentryDeferred,
  createReentryStore,
  getById,
  notifyError,
} from "./DashboardEditorReentry.fixtures";
import {
  clickReentryAction as _click,
  renderReentryRoute as _render,
  settleReentrySave as _settle,
  waitForReentrySave as _wait,
} from "./DashboardEditorReentryRouter.fixtures";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";

type Store = ReturnType<typeof createReentryStore>;

beforeEach(() => {
  DashboardSaveQueue.resetDashboardSaveQueuesForTest();
});
afterEach(() => {
  DashboardSaveQueue.resetDashboardSaveQueuesForTest();
  vi.resetAllMocks();
});

/** Commits a publish, which moves the row version and leaves the document. */
function _publish(store: Store): void {
  const row = store.read();
  store.replace({
    ...row,
    visibility: "workspace",
    snapshotRevision: "55555555-5555-4555-8555-555555555555",
    updatedAt: new Date(Date.parse(row.updatedAt) + 1).toISOString(),
  });
}

function _getBlockIds(store: Store): unknown[] {
  return (store.read().config as AvaPageData).content.map(prop("props.id"));
}

/** Reloads the route the way a finished or refused publish does. */
async function _reload(
  router: Awaited<ReturnType<typeof _render>>,
): Promise<void> {
  await act(async () => {
    await router.invalidate();
  });
}

describe("dashboard editor when a publish reloads its route", () => {
  it("shows a teammate's block after a refused publish and keeps it in the next save", async () => {
    const store = createReentryStore({ settlesImmediately: true });
    const router = await _render();
    store.addExternalBlock();
    await _reload(router);
    expect(screen.getByTestId("content-count")).toHaveTextContent("1");
    _click("Add block");
    _click("Save");
    await waitFor(() => {
      expect(screen.getByTestId("unsaved")).toHaveTextContent("false");
    });
    expect(notifyError).not.toHaveBeenCalled();
    expect(_getBlockIds(store)).toEqual(["block-A", "block-B"]);
  });

  it("keeps unsaved edits and refuses to save them over a teammate's block after a refused publish", async () => {
    const store = createReentryStore({ settlesImmediately: true });
    const router = await _render();
    _click("Rename");
    store.addExternalBlock();
    await _reload(router);
    expect(screen.getByTestId("title")).toHaveTextContent("Editor title");
    _click("Save");
    await waitFor(() => {
      expect(notifyError).toHaveBeenLastCalledWith(
        expect.stringContaining("Copy your changes"),
      );
    });
    expect(_getBlockIds(store)).toEqual(["block-A"]);
    expect(store.read().name).toBe("Initial");
  });

  it("saves edits made while a save overlapped the reload that follows a publish", async () => {
    const store = createReentryStore();
    const router = await _render();
    _publish(store);
    const loaderRead = createReentryDeferred<Dashboard.T>();
    getById.mockReturnValueOnce(loaderRead.promise);
    let reload = Promise.resolve();
    act(() => {
      reload = router.invalidate();
    });
    await waitFor(() => {
      expect(getById).toHaveBeenCalledTimes(2);
    });
    // The save starts from the version before the publish. The reload then
    // brings the published version, before that save has landed.
    _click("Save");
    await _wait({ store, count: 1 });
    await act(async () => {
      loaderRead.resolve(store.read());
      await reload;
    });
    _click("Add block");
    await act(async () => {
      store.pending[0]!.resolve(store.read());
    });
    await _wait({ store, count: 2 });
    await _settle({ store, index: 1 });
    expect(_getBlockIds(store)).toEqual([]);
    _click("Save");
    await _wait({ store, count: 3 });
    await _settle({ store, index: 2 });
    expect(notifyError).not.toHaveBeenCalled();
    expect(_getBlockIds(store)).toEqual(["block-A"]);
    expect(store.read().visibility).toBe("workspace");
  });
});
