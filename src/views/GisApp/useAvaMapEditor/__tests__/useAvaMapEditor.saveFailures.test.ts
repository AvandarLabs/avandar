// @vitest-environment happy-dom
import { noop, sleep } from "@avandar/utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { MapSaveConflictError } from "@/clients/maps/AvaMapClient/MapSaveConflictError";
import { MapSavePermissionError } from "@/clients/maps/AvaMapClient/MapSavePermissionError";
import { MapSaveValidationError } from "@/clients/maps/AvaMapClient/MapSaveValidationError";
import { act, renderHook, waitFor } from "@/test-utils";
import {
  createAvaMapFixture,
  invalidateQueriesMock,
  loggerErrorMock,
  notifyErrorMock,
  resetEditorMocks,
  saveMapConfigMock,
} from "@/views/GisApp/useAvaMapEditor/__tests__/useAvaMapEditor.fixtures";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { MapSaveFailureReason } from "@/views/GisApp/useAvaMapEditor/useAvaMapEditor";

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

vi.mock("@/utils/notifications/notify", async (importOriginal) => {
  const fixtures =
    await import("@/views/GisApp/useAvaMapEditor/__tests__/useAvaMapEditor.fixtures");
  return {
    ...(await importOriginal<object>()),
    notifyError: fixtures.notifyErrorMock,
  };
});

const { useAvaMapEditor } =
  await import("@/views/GisApp/useAvaMapEditor/useAvaMapEditor");

/** How long to wait so a debounced autosave would have run. */
const PAST_AUTOSAVE_DELAY_MS = 850;

function _makeValidationError(mapId: AvaMap.Id): MapSaveValidationError {
  const result = z.strictObject({ color: z.string() }).safeParse({
    color: "#d7301f",
    value: "High",
  });
  if (result.success) {
    throw new Error("Expected the legend entry to fail validation.");
  }
  return new MapSaveValidationError(mapId, result.error);
}

/** Renders the editor and waits for its first edit's autosave to fail. */
async function _renderFailedEditor(avaMap: AvaMap.T) {
  const rendered = renderHook(() => {
    return useAvaMapEditor(avaMap);
  });
  act(() => {
    rendered.result.current.updateName("Cholera response");
  });
  await waitFor(() => {
    expect(rendered.result.current.saveStatus.saveState).toBe("failed");
  });
  return rendered;
}

const FAILURE_CASES: Array<{
  errorName: string;
  failureReason: MapSaveFailureReason;
  makeError: (mapId: AvaMap.Id) => Error;
}> = [
  {
    errorName: "config the schema rejects",
    failureReason: "validation",
    makeError: _makeValidationError,
  },
  {
    errorName: "stale map revision",
    failureReason: "conflict",
    makeError: (mapId) => {
      return new MapSaveConflictError(mapId);
    },
  },
  {
    errorName: "map the user cannot edit",
    failureReason: "permission",
    makeError: (mapId) => {
      return new MapSavePermissionError(mapId);
    },
  },
  {
    errorName: "server or connection error",
    failureReason: "network",
    makeError: () => {
      return new Error("offline");
    },
  },
];

describe("useAvaMapEditor save failures", () => {
  beforeEach(() => {
    resetEditorMocks();
  });

  it("keeps the edit on screen when a save fails", async () => {
    saveMapConfigMock.mockRejectedValueOnce(new Error("offline"));
    const { result } = await _renderFailedEditor(createAvaMapFixture());

    expect(result.current.name).toBe("Cholera response");
  });

  it("leaves the map list cached when a save fails", async () => {
    saveMapConfigMock.mockRejectedValueOnce(new Error("offline"));
    await _renderFailedEditor(createAvaMapFixture());

    expect(invalidateQueriesMock).not.toHaveBeenCalled();
  });

  it.each(FAILURE_CASES)(
    "reports a $errorName as a $failureReason failure",
    async ({ failureReason, makeError }) => {
      const avaMap = createAvaMapFixture();
      saveMapConfigMock.mockRejectedValueOnce(makeError(avaMap.id));
      const { result } = await _renderFailedEditor(avaMap);

      expect(result.current.saveStatus.failureReason).toBe(failureReason);
    },
  );

  it("logs a failed save with the map id and failure reason", async () => {
    const avaMap = createAvaMapFixture();
    const validationError = _makeValidationError(avaMap.id);
    saveMapConfigMock.mockRejectedValueOnce(validationError);
    await _renderFailedEditor(avaMap);

    expect(loggerErrorMock).toHaveBeenCalledWith(validationError, {
      mapId: avaMap.id,
      failureReason: "validation",
    });
  });

  it("keeps showing the failure after a later edit", async () => {
    saveMapConfigMock.mockRejectedValueOnce(new Error("offline"));
    const { result } = await _renderFailedEditor(createAvaMapFixture());

    act(() => {
      result.current.updateName("Cholera response, week 2");
    });

    expect(result.current.saveStatus).toEqual({
      saveState: "failed",
      failureReason: "network",
    });
  });

  it("keeps the unresolved failure while a retry is saving", async () => {
    saveMapConfigMock
      .mockRejectedValueOnce(new Error("offline"))
      .mockImplementationOnce(() => {
        return new Promise(noop);
      });
    const { result } = await _renderFailedEditor(createAvaMapFixture());

    act(() => {
      result.current.saveNow();
    });

    expect(result.current.saveStatus).toEqual({
      saveState: "saving",
      failureReason: "network",
    });
  });

  it("clears the failure once a retried save succeeds", async () => {
    saveMapConfigMock.mockRejectedValueOnce(new Error("offline"));
    const { result } = await _renderFailedEditor(createAvaMapFixture());

    act(() => {
      result.current.saveNow();
    });

    await waitFor(() => {
      expect(result.current.saveStatus).toEqual({
        saveState: "saved",
        failureReason: undefined,
      });
    });
  });

  it("clears the failure once a later edit saves", async () => {
    saveMapConfigMock.mockRejectedValueOnce(new Error("offline"));
    const { result } = await _renderFailedEditor(createAvaMapFixture());

    act(() => {
      result.current.updateName("Cholera response, week 2");
    });

    await waitFor(() => {
      expect(result.current.saveStatus).toEqual({
        saveState: "saved",
        failureReason: undefined,
      });
    });
  });

  it("keeps a failure unresolved while saving a newer queued revision", async () => {
    const rejectSaves: Array<(error: Error) => void> = [];
    saveMapConfigMock
      .mockImplementationOnce(() => {
        return new Promise<void>((_resolve, reject) => {
          rejectSaves.push(reject);
        });
      })
      .mockImplementationOnce(() => {
        return new Promise(noop);
      });
    const avaMap = createAvaMapFixture();
    const { result } = renderHook(() => {
      return useAvaMapEditor(avaMap);
    });

    act(() => {
      result.current.updateName("First revision");
      result.current.saveNow();
      result.current.updateName("Latest revision");
      result.current.saveNow();
    });
    await act(async () => {
      rejectSaves[0]?.(new Error("offline"));
    });

    expect(result.current.saveStatus).toEqual({
      saveState: "saving",
      failureReason: "network",
    });
  });

  it("reports the newer revision's save when an older save fails", async () => {
    const rejectSaves: Array<(error: Error) => void> = [];
    saveMapConfigMock.mockImplementationOnce(() => {
      return new Promise<void>((_resolve, reject) => {
        rejectSaves.push(reject);
      });
    });
    const { result } = renderHook(() => {
      return useAvaMapEditor(createAvaMapFixture());
    });

    act(() => {
      result.current.updateName("First revision");
      result.current.saveNow();
    });
    act(() => {
      result.current.updateName("Latest revision");
      result.current.saveNow();
    });
    await act(async () => {
      rejectSaves[0]?.(new Error("offline"));
    });

    await waitFor(() => {
      expect(result.current.saveStatus).toEqual({
        saveState: "saved",
        failureReason: undefined,
      });
    });
  });

  it.each(FAILURE_CASES.slice(1, 3))(
    "stops saving after a $failureReason failure no retry can fix",
    async ({ failureReason, makeError }) => {
      const avaMap = createAvaMapFixture();
      saveMapConfigMock.mockRejectedValueOnce(makeError(avaMap.id));
      const { result } = await _renderFailedEditor(avaMap);

      act(() => {
        result.current.updateName("Cholera response, week 2");
        result.current.saveNow();
      });
      await act(async () => {
        await sleep(PAST_AUTOSAVE_DELAY_MS);
      });

      expect(saveMapConfigMock).toHaveBeenCalledTimes(1);
      expect(result.current.saveStatus).toEqual({
        saveState: "failed",
        failureReason,
      });
    },
  );

  it("sends no save on unmount once the map conflicted", async () => {
    const avaMap = createAvaMapFixture();
    saveMapConfigMock.mockRejectedValueOnce(
      new MapSaveConflictError(avaMap.id),
    );
    const { result, unmount } = await _renderFailedEditor(avaMap);

    act(() => {
      result.current.updateName("Cholera response, week 2");
    });
    unmount();

    expect(saveMapConfigMock).toHaveBeenCalledTimes(1);
  });

  it("does not retry an unchanged validation failure on manual save or unmount", async () => {
    const avaMap = createAvaMapFixture();
    saveMapConfigMock.mockRejectedValue(_makeValidationError(avaMap.id));
    const { result, unmount } = await _renderFailedEditor(avaMap);

    await act(async () => {
      result.current.saveNow();
    });
    expect(result.current.saveStatus).toEqual({
      saveState: "failed",
      failureReason: "validation",
    });
    unmount();

    expect(saveMapConfigMock).toHaveBeenCalledTimes(1);
    expect(loggerErrorMock).toHaveBeenCalledTimes(1);
    expect(notifyErrorMock).not.toHaveBeenCalled();
  });

  it.each(["manual save", "unmount"])(
    "flushes a newer edit on %s after a validation failure",
    async (trigger) => {
      const avaMap = createAvaMapFixture();
      saveMapConfigMock.mockRejectedValueOnce(_makeValidationError(avaMap.id));
      const { result, unmount } = await _renderFailedEditor(avaMap);

      act(() => {
        result.current.updateName("Corrected map");
      });
      if (trigger === "manual save") {
        await act(async () => {
          result.current.saveNow();
        });
      } else {
        unmount();
      }

      expect(saveMapConfigMock).toHaveBeenCalledTimes(2);
      expect(saveMapConfigMock.mock.calls[1]?.[0]?.name).toBe("Corrected map");
    },
  );

  it("tells the author when the save sent on leaving fails", async () => {
    saveMapConfigMock.mockRejectedValueOnce(new Error("offline"));
    const { result, unmount } = renderHook(() => {
      return useAvaMapEditor(createAvaMapFixture());
    });

    act(() => {
      result.current.updateName("Cholera response");
    });
    unmount();

    await waitFor(() => {
      expect(notifyErrorMock).toHaveBeenCalledTimes(1);
    });
  });

  it("reports a permission failure that arrives after navigation", async () => {
    const avaMap = createAvaMapFixture();
    const rejectSaves: Array<(error: Error) => void> = [];
    saveMapConfigMock.mockImplementationOnce(() => {
      return new Promise<void>((_resolve, reject) => {
        rejectSaves.push(reject);
      });
    });
    const { result, unmount } = renderHook(() => {
      return useAvaMapEditor(avaMap);
    });

    act(() => {
      result.current.updateName("Cholera response");
      result.current.saveNow();
    });
    unmount();
    await act(async () => {
      rejectSaves[0]?.(new MapSavePermissionError(avaMap.id));
    });

    expect(notifyErrorMock).toHaveBeenCalledTimes(1);
    expect(saveMapConfigMock).toHaveBeenCalledTimes(1);
  });
});
