import "../../__tests__/DashboardEditorReentry.setup";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@/test-utils";
import { DashboardEditorStateManager } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import { DashboardSaveQueue } from "@/views/DashboardApp/DashboardEditorView/DashboardSaveQueue/DashboardSaveQueue";
import {
  createReentryDeferred,
  createReentryStore,
  DASHBOARD_ID,
} from "../../__tests__/DashboardEditorReentry.fixtures";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { QueuedDashboardSave } from "@/views/DashboardApp/DashboardEditorView/DashboardSaveQueue/DashboardSaveQueue";
import type { RenderHookResult } from "@testing-library/react";

afterEach(() => {
  DashboardSaveQueue.resetDashboardSaveQueuesForTest();
  vi.resetAllMocks();
});

function _renderManager(): RenderHookResult<
  {
    state: ReturnType<typeof DashboardEditorStateManager.useState>;
    dispatch: ReturnType<typeof DashboardEditorStateManager.useDispatch>;
  },
  unknown
> {
  return renderHook(
    () => {
      return {
        state: DashboardEditorStateManager.useState(),
        dispatch: DashboardEditorStateManager.useDispatch(),
      };
    },
    { wrapper: DashboardEditorStateManager.Provider },
  );
}

function _createEntry(options: {
  store: ReturnType<typeof createReentryStore>;
  dispatch: QueuedDashboardSave["dispatch"];
}): QueuedDashboardSave {
  const row = options.store.read();
  return {
    workspaceId: row.workspaceId,
    dashboardId: DASHBOARD_ID,
    dashboardTitle: row.name ?? "Untitled",
    seedVersion: DashboardSaveQueue.getSeedVersionFromDashboard(row),
    conflictMessage: "Copy your changes",
    savedData: row.config as AvaPageData,
    epoch: 1,
    savedMessage: "Saved",
    queryClient: new QueryClient(),
    saveIfUnchangedAsync: vi.fn().mockResolvedValue(undefined),
    dispatch: options.dispatch,
    onError: vi.fn(),
    isCurrentVisit: () => {
      return false;
    },
  };
}

describe("dashboard save settlement delivery", () => {
  it("reports whether a later save is queued through both success settlement paths", async () => {
    const store = createReentryStore();
    const { result } = _renderManager();
    const direct = vi.fn(result.current.dispatch.markSaved);
    const listener =
      vi.fn<
        Parameters<
          typeof DashboardSaveQueue.subscribeToDashboardSaveSettlement
        >[0]["listener"]
      >();
    DashboardSaveQueue.subscribeToDashboardSaveSettlement({
      dashboardId: DASHBOARD_ID,
      listener,
    });
    const dispatch = { ...result.current.dispatch, markSaved: direct };
    const first = createReentryDeferred<Dashboard.T>();
    const entry = {
      ..._createEntry({ store, dispatch }),
      saveIfUnchangedAsync: vi.fn().mockReturnValue(first.promise),
    };
    const nextEntry = {
      ..._createEntry({ store, dispatch }),
      saveIfUnchangedAsync: vi.fn().mockResolvedValue(store.read()),
    };
    await act(async () => {
      DashboardSaveQueue.enqueueDashboardSave(entry);
      DashboardSaveQueue.enqueueDashboardSave(nextEntry);
      first.resolve(store.read());
      await DashboardSaveQueue.waitForPendingDashboardSaves(DASHBOARD_ID);
    });
    expect(
      direct.mock.calls.map(([payload]) => {
        return payload?.hasLaterPendingSave;
      }),
    ).toEqual([true, false]);
    expect(
      listener.mock.calls.map(([settlement]) => {
        return settlement.hasLaterPendingSave;
      }),
    ).toEqual([true, false]);
  });

  it("reports conflict to both direct dispatch and reopened-editor listeners", async () => {
    const store = createReentryStore();
    const { result } = _renderManager();
    const direct = vi.fn(result.current.dispatch.markSaveFailed);
    const listener =
      vi.fn<
        Parameters<
          typeof DashboardSaveQueue.subscribeToDashboardSaveSettlement
        >[0]["listener"]
      >();
    DashboardSaveQueue.subscribeToDashboardSaveSettlement({
      dashboardId: DASHBOARD_ID,
      listener,
    });
    const entry = _createEntry({
      store,
      dispatch: { ...result.current.dispatch, markSaveFailed: direct },
    });
    await act(async () => {
      DashboardSaveQueue.enqueueDashboardSave(entry);
      await DashboardSaveQueue.waitForPendingDashboardSaves(DASHBOARD_ID);
    });
    expect(direct).toHaveBeenCalledWith({
      dashboardId: DASHBOARD_ID,
      epoch: 1,
      savedData: entry.savedData,
      isConflict: true,
    });
    expect(listener).toHaveBeenCalledWith({ entry, isConflict: true });
  });
});
