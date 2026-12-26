// @vitest-environment happy-dom
import { noop } from "@avandar/utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MapSaveConflictError } from "@/clients/maps/AvaMapClient/MapSaveConflictError";
import { MapSavePermissionError } from "@/clients/maps/AvaMapClient/MapSavePermissionError";
import { act, renderHook, waitFor } from "@/test-utils";
import {
  createAvaMapFixture,
  resetEditorMocks,
  saveMapConfigMock,
} from "@/views/GisApp/useAvaMapEditor/__tests__/useAvaMapEditor.fixtures";

vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", async () => {
  const fixtures =
    await import("@/views/GisApp/useAvaMapEditor/__tests__/useAvaMapEditor.fixtures");
  return fixtures.AvaMapClientMockModule;
});

vi.mock("@/config/AvaQueryClient", async () => {
  const fixtures =
    await import("@/views/GisApp/useAvaMapEditor/__tests__/useAvaMapEditor.fixtures");
  return fixtures.AvaQueryClientMockModule;
});

vi.mock("@/utils/Logger", async () => {
  const fixtures =
    await import("@/views/GisApp/useAvaMapEditor/__tests__/useAvaMapEditor.fixtures");
  return fixtures.LoggerMockModule;
});

const { useAvaMapEditor } =
  await import("@/views/GisApp/useAvaMapEditor/useAvaMapEditor");

/** Fires a cancelable `beforeunload` and reports whether it was blocked. */
function _isPageUnloadBlocked(): boolean {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

function _renderEditor() {
  return renderHook(() => {
    return useAvaMapEditor(createAvaMapFixture());
  });
}

describe("useAvaMapEditor unload warning", () => {
  beforeEach(() => {
    resetEditorMocks();
  });

  it("holds update reloads and confirms manual retry while an unmount-flushed map save is in flight, then releases on settlement", async () => {
    let finishSave: () => void = noop;
    saveMapConfigMock.mockImplementationOnce(() => {
      return new Promise<void>((resolve) => {
        finishSave = resolve;
      });
    });
    const { UploadsInProgress } =
      await import("@/lib/offline/UploadsInProgress/UploadsInProgress");
    const { result, unmount } = _renderEditor();

    act(() => {
      result.current.updateName("Cholera response");
    });
    unmount();
    expect(UploadsInProgress.hasAny()).toBe(true);

    vi.useFakeTimers();
    vi.stubEnv("DEV", false);
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
    sessionStorage.clear();
    const { AppUpdateWait } =
      await import("@/lib/offline/AppUpdateWait/AppUpdateWait");

    AppUpdateWait.reportError(
      Object.assign(
        new Error(
          "Could not find the table 'public.dashboards' in the schema cache",
        ),
        { code: "PGRST205" },
      ),
    );
    await vi.advanceTimersByTimeAsync(5_000);
    expect(reload).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(9 * 60_000);
    expect(AppUpdateWait.getStatus()).toBe("held");
    expect(reload).not.toHaveBeenCalled();

    finishSave();
    await vi.advanceTimersByTimeAsync(0);
    expect(UploadsInProgress.hasAny()).toBe(false);

    await vi.advanceTimersByTimeAsync(60_000);
    expect(reload).toHaveBeenCalledTimes(1);

    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    sessionStorage.clear();
  });

  it("releases UploadsInProgress when an unmount-flushed map save fails", async () => {
    let failSave: (error: Error) => void = noop;
    saveMapConfigMock.mockImplementationOnce(() => {
      return new Promise<void>((_resolve, reject) => {
        failSave = reject;
      });
    });
    const { UploadsInProgress } =
      await import("@/lib/offline/UploadsInProgress/UploadsInProgress");
    const { result, unmount } = _renderEditor();

    act(() => {
      result.current.updateName("Cholera response");
    });
    unmount();
    expect(UploadsInProgress.hasAny()).toBe(true);

    failSave(new Error("offline"));
    await waitFor(() => {
      expect(UploadsInProgress.hasAny()).toBe(false);
    });
  });

  it("lets the page unload when every change is saved", () => {
    _renderEditor();

    expect(_isPageUnloadBlocked()).toBe(false);
  });

  it("asks before unloading while an edit waits to autosave", () => {
    const { result } = _renderEditor();

    act(() => {
      result.current.updateName("Cholera response");
    });

    expect(result.current.saveStatus.saveState).toBe("unsaved");
    expect(_isPageUnloadBlocked()).toBe(true);
  });

  it("asks before unloading while a save is in flight", async () => {
    let releaseSave = noop;
    saveMapConfigMock.mockImplementationOnce(() => {
      return new Promise<void>((resolve) => {
        releaseSave = resolve;
      });
    });
    const { result } = _renderEditor();

    act(() => {
      result.current.updateName("Cholera response");
      result.current.saveNow();
    });

    expect(result.current.saveStatus.saveState).toBe("saving");
    expect(_isPageUnloadBlocked()).toBe(true);
    await act(async () => {
      releaseSave();
    });
  });

  it("asks before unloading after a save fails", async () => {
    saveMapConfigMock.mockRejectedValueOnce(new Error("offline"));
    const { result } = _renderEditor();

    act(() => {
      result.current.updateName("Cholera response");
      result.current.saveNow();
    });
    await waitFor(() => {
      expect(result.current.saveStatus.saveState).toBe("failed");
    });

    expect(_isPageUnloadBlocked()).toBe(true);
  });

  it("holds every update retry after a terminal map conflict", async () => {
    const avaMap = createAvaMapFixture();
    saveMapConfigMock.mockRejectedValueOnce(
      new MapSaveConflictError(avaMap.id),
    );
    const { result, unmount } = renderHook(() => {
      return useAvaMapEditor(avaMap);
    });
    act(() => {
      result.current.updateName("Cholera response");
      result.current.saveNow();
    });
    await waitFor(() => {
      expect(result.current.saveStatus).toEqual({
        saveState: "failed",
        failureReason: "conflict",
      });
    });
    vi.useFakeTimers();
    vi.stubEnv("DEV", false);
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
    sessionStorage.clear();
    vi.resetModules();
    const { AppUpdateWait } =
      await import("@/lib/offline/AppUpdateWait/AppUpdateWait");
    AppUpdateWait.reportError(
      Object.assign(
        new Error(
          "Could not find the table 'public.dashboards' in the schema cache",
        ),
        { code: "PGRST205" },
      ),
    );
    await vi.advanceTimersByTimeAsync(5_000 + 9 * 60_000);
    expect(AppUpdateWait.getStatus()).toBe("held");
    await vi.advanceTimersByTimeAsync(20 * 60_000);
    expect(AppUpdateWait.getStatus()).toBe("held");
    expect(reload).not.toHaveBeenCalled();
    expect(
      JSON.parse(sessionStorage.getItem("ava:app-update-wait")!).tryCount,
    ).toBe(30);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(AppUpdateWait.getStatus()).toBe("stopped");
    expect(reload).not.toHaveBeenCalled();
    unmount();
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    sessionStorage.clear();
  });

  it("lets the page unload once the map turns out to be one the user cannot edit", async () => {
    const avaMap = createAvaMapFixture();
    saveMapConfigMock.mockRejectedValueOnce(
      new MapSavePermissionError(avaMap.id),
    );
    const { result } = renderHook(() => {
      return useAvaMapEditor(avaMap);
    });

    act(() => {
      result.current.updateName("Cholera response");
      result.current.saveNow();
    });
    await waitFor(() => {
      expect(result.current.saveStatus.saveState).toBe("failed");
    });

    expect(_isPageUnloadBlocked()).toBe(false);
  });

  it("lets the page unload again once the edit saves", async () => {
    const { result } = _renderEditor();

    act(() => {
      result.current.updateName("Cholera response");
      result.current.saveNow();
    });
    await waitFor(() => {
      expect(result.current.saveStatus.saveState).toBe("saved");
    });

    expect(_isPageUnloadBlocked()).toBe(false);
  });

  it("stops asking once the editor unmounts", () => {
    const { result, unmount } = _renderEditor();

    act(() => {
      result.current.updateName("Cholera response");
    });
    unmount();

    expect(_isPageUnloadBlocked()).toBe(false);
  });

});
