import "./DashboardEditorReentry.setup";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen } from "@/test-utils";
import { resetDashboardSaveQueuesForTest } from "@/views/DashboardApp/DashboardEditorView/dashboardSaveQueue";
import {
  createReentryStore,
  DASHBOARD_ID,
  EDIT_PATH,
  getById,
} from "./DashboardEditorReentry.fixtures";
import {
  clickReentryAction as _click,
  renderReentryRoute as _render,
  settleReentrySave as _settle,
  waitForReentrySave as _wait,
} from "./DashboardEditorReentryRouter.fixtures";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";

afterEach(() => {
  resetDashboardSaveQueuesForTest();
  vi.resetAllMocks();
});
beforeEach(() => {
  resetDashboardSaveQueuesForTest();
});

async function _reload(
  router: Awaited<ReturnType<typeof _render>>,
): Promise<void> {
  await act(async () => {
    await router.invalidate();
  });
}

function _seed(): Record<string, unknown> {
  return JSON.parse(screen.getByTestId("seed-version").textContent ?? "{}");
}

describe("dashboard loader delivery after confirmed saves", () => {
  it("never reverts a clean V2 seed to a late cached V1 loader row after save settlement", async () => {
    const store = createReentryStore();
    const router = await _render();
    _click("Add block");
    _click("Save");
    await _wait({ store, count: 1 });
    await _settle({ store, index: 0 });
    const staleV1 = store.read();
    _click("Add block");
    _click("Save");
    await _wait({ store, count: 2 });
    await _settle({ store, index: 1 });
    const persistedV2 = store.read();
    const seed = _seed();
    const revision = screen.getByTestId("editor-revision").textContent;
    getById.mockResolvedValue(staleV1);
    await _reload(router);
    expect(screen.getByTestId("content-count")).toHaveTextContent("2");
    expect(_seed()).toEqual(seed);
    expect(screen.getByTestId("editor-revision").textContent).toBe(revision);
    _click("Rename");
    _click("Save");
    await _wait({ store, count: 3 });
    await _settle({ store, index: 2 });
    expect(store.attempts[2]?.expectedVersion.updatedAt).toBe(
      persistedV2.updatedAt,
    );
    expect(store.read().name).toBe("Editor title");
    expect((store.read().config as AvaPageData).content).toHaveLength(2);
    expect(screen.getByTestId("unsaved")).toHaveTextContent("false");
  });

  it("saves a navigated dashboard B against B's row version while A was active", async () => {
    const store = createReentryStore();
    const router = await _render();
    const dashboardB = {
      ...store.read(),
      id: "77777777-7777-4777-8777-777777777777" as Dashboard.Id,
      name: "Dashboard B",
      updatedAt: "2026-12-21T00:00:00.987654Z",
    };
    store.replace(dashboardB);
    await act(async () => {
      await router.navigate({
        to: EDIT_PATH.replace(DASHBOARD_ID, dashboardB.id),
      });
    });
    expect(screen.getByTestId("active-dashboard")).toHaveTextContent(
      dashboardB.id,
    );
    expect(screen.getByTestId("title")).toHaveTextContent("Dashboard B");
    _click("Rename");
    _click("Save");
    await _wait({ store, count: 1 });
    await _settle({ store, index: 0 });
    expect(store.attempts[0]).toMatchObject({
      dashboardId: dashboardB.id,
      expectedVersion: { updatedAt: dashboardB.updatedAt },
    });
    expect(store.read().id).toBe(dashboardB.id);
    expect(store.read().name).toBe("Editor title");
    expect(screen.getByTestId("unsaved")).toHaveTextContent("false");
  });
});
