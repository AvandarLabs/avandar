import "./DashboardEditorReentry.setup";
import { prop } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen } from "@/test-utils";
import { DashboardSaveQueue } from "@/views/DashboardApp/DashboardEditorView/DashboardSaveQueue/DashboardSaveQueue";
import {
  createReentryStore,
  DASHBOARD_ID,
  getById,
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
  DashboardSaveQueue.resetDashboardSaveQueuesForTest();
  vi.resetAllMocks();
});
beforeEach(() => {
  DashboardSaveQueue.resetDashboardSaveQueuesForTest();
});

function _pending(store: ReturnType<typeof createReentryStore>) {
  return DashboardSaveQueue.getLatestPendingDashboardSnapshot({
    workspaceId: store.read().workspaceId,
    dashboardId: DASHBOARD_ID,
  });
}

async function _failSecondSave(
  store: ReturnType<typeof createReentryStore>,
): Promise<void> {
  _click("Add block");
  _click("Save");
  await _wait({ store, count: 1 });
  _click("Rename");
  _click("Save");
  await act(async () => {
    store.pending[0]!.resolve(store.read());
  });
  await _wait({ store, count: 2 });
  await act(async () => {
    store.pending[1]!.reject(new Error("Temporary offline failure"));
    await DashboardSaveQueue.waitForPendingDashboardSaves(DASHBOARD_ID);
  });
}

describe("dashboard failed-save recovery through the edit route", () => {
  it.each([false, true])(
    "keeps a third edit equal to ancestor S1 dirty through queued S2, reopened=%s",
    async (reopened) => {
      const store = createReentryStore();
      const router = await _render();
      _click("Add block");
      _click("Save");
      await _wait({ store, count: 1 });
      _click("Rename");
      _click("Save");
      if (reopened) {
        await _leave(router);
        await _reenter(router);
      }
      _click("Restore title");
      const draft = JSON.parse(screen.getByTestId("editor-data").textContent!);
      expect(draft).toEqual(store.attempts[0]?.config);
      expect(screen.getByTestId("unsaved")).toHaveTextContent("true");
      await act(async () => {
        store.pending[0]!.resolve(store.read());
      });
      await _wait({ store, count: 2 });
      expect(screen.getByTestId("unsaved")).toHaveTextContent("true");
      expect(
        JSON.parse(screen.getByTestId("seed-version").textContent!),
      ).toEqual(DashboardSaveQueue.getSeedVersionFromDashboard(store.read()));
      await _settle({ store, index: 1 });
      const persistedV2 = store.read();
      expect(persistedV2.name).toBe("Editor title");
      expect(screen.getByTestId("title")).toHaveTextContent("Initial");
      expect(screen.getByTestId("unsaved")).toHaveTextContent("true");
      expect(screen.getByTestId("content-count")).toHaveTextContent("1");
      expect(
        JSON.parse(screen.getByTestId("seed-version").textContent!),
      ).toEqual(DashboardSaveQueue.getSeedVersionFromDashboard(persistedV2));
      _click("Save");
      await _wait({ store, count: 3 });
      await _settle({ store, index: 2 });
      expect(store.attempts[2]?.expectedVersion).toEqual(
        DashboardSaveQueue.getSeedVersionFromDashboard(persistedV2),
      );
      expect(store.read().name).toBe("Initial");
      expect(store.read().config).toEqual(draft);
      expect(screen.getByTestId("unsaved")).toHaveTextContent("false");
      expect(screen.getByTestId("pending-save-data")).toBeEmptyDOMElement();
      expect(_pending(store)).toBeUndefined();
    },
  );

  it("clears an edited recovered draft after its own successful save with nothing queued", async () => {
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
    await _reenter(router);
    expect(screen.getByTestId("pending-save-data")).not.toBeEmptyDOMElement();
    _click("Restore title");
    _click("Add block");
    const draft = JSON.parse(screen.getByTestId("editor-data").textContent!);
    _click("Save");
    await _wait({ store, count: 2 });
    await _settle({ store, index: 1 });
    expect(store.read().name).toBe("Initial");
    expect(store.read().config).toEqual(draft);
    expect((store.read().config as AvaPageData).content).toHaveLength(1);
    expect(screen.getByTestId("unsaved")).toHaveTextContent("false");
    expect(screen.getByTestId("pending-save-data")).toBeEmptyDOMElement();
    expect(_pending(store)).toBeUndefined();
  });

  it.each([
    "leave and reopen",
    "two view unmount/remount cycles",
    "older cached loader row",
  ])("retries S2 against S1's confirmed base after %s", async (scenario) => {
    const store = createReentryStore();
    const cachedV0 = store.read();
    const router = await _render();
    await _failSecondSave(store);
    const persistedV1 = store.read();
    if (scenario === "two view unmount/remount cycles") {
      _click("Unmount editor");
      _click("Mount editor");
      _click("Unmount editor");
      _click("Mount editor");
    } else {
      await _leave(router);
      if (scenario === "older cached loader row") {
        getById.mockResolvedValue(cachedV0);
      }
      await _reenter(router);
    }
    expect(screen.getByTestId("unsaved")).toHaveTextContent("true");
    expect(screen.getByTestId("title")).toHaveTextContent("Editor title");
    expect(screen.getByTestId("content-count")).toHaveTextContent("1");
    expect(_pending(store)?.seedVersion.updatedAt).toBe(persistedV1.updatedAt);
    _click("Save");
    await _wait({ store, count: 3 });
    await _settle({ store, index: 2 });
    expect(store.attempts[2]?.expectedVersion.updatedAt).toBe(
      persistedV1.updatedAt,
    );
    expect(store.read().name).toBe("Editor title");
    expect((store.read().config as AvaPageData).content[0]?.props.id).toBe(
      "block-A",
    );
    expect(screen.getByTestId("unsaved")).toHaveTextContent("false");
    expect(_pending(store)).toBeUndefined();
  });

  it("advances an ancestor acknowledgment chain before a third dirty save on a reopened S2 snapshot", async () => {
    const store = createReentryStore();
    const router = await _render();
    _click("Add block");
    _click("Save");
    await _wait({ store, count: 1 });
    _click("Rename");
    _click("Save");
    await _leave(router);
    await _reenter(router);
    _click("Add block");
    await act(async () => {
      store.pending[0]!.resolve(store.read());
    });
    await _wait({ store, count: 2 });
    await _settle({ store, index: 1 });
    const persistedV2 = store.read();
    expect(screen.getByTestId("unsaved")).toHaveTextContent("true");
    expect(screen.getByTestId("content-count")).toHaveTextContent("2");
    _click("Save");
    await _wait({ store, count: 3 });
    await _settle({ store, index: 2 });
    expect(store.attempts[2]?.expectedVersion.updatedAt).toBe(
      persistedV2.updatedAt,
    );
    expect(
      (store.read().config as AvaPageData).content.map(prop("props.id")),
    ).toEqual(["block-A", "block-B"]);
    expect(store.read().name).toBe("Editor title");
    expect(screen.getByTestId("unsaved")).toHaveTextContent("false");
  });
});
