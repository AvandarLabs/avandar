// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { MapSaveConflictError } from "@/clients/maps/AvaMapClient/MapSaveConflictError";
import { act, renderHook, waitFor } from "@/test-utils";
import {
  createAvaMapFixture,
  invalidateQueriesMock,
  loggerErrorMock,
  resetEditorMocks,
  saveMapConfigMock,
} from "@/views/GisApp/useAvaMapEditor/__tests__/useAvaMapEditor.fixtures";
import type { AvaMap } from "$/models/AvaMap/AvaMap";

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

/** A schema error for a legend entry carrying a key the schema rejects. */
function _makeLegendKeyError(): z.ZodError {
  const result = z
    .strictObject({ entries: z.array(z.strictObject({ color: z.string() })) })
    .safeParse({ entries: [{ color: "#d7301f", value: "High" }] });
  if (result.success) {
    throw new Error("Expected the legend entry to fail validation.");
  }
  return result.error;
}

/** Renders the editor and waits for its first edit's autosave to fail. */
async function _renderFailedEditor(avaMap: AvaMap.T = createAvaMapFixture()) {
  const rendered = renderHook(() => {
    return useAvaMapEditor(avaMap);
  });
  act(() => {
    rendered.result.current.updateName("Cholera response");
  });
  await waitFor(() => {
    expect(rendered.result.current.saveState).toBe("failed");
  });
  return rendered;
}

describe("useAvaMapEditor save failures", () => {
  beforeEach(() => {
    resetEditorMocks();
  });

  it("keeps the edit on screen when a save fails", async () => {
    saveMapConfigMock.mockRejectedValueOnce(new Error("offline"));
    const { result } = await _renderFailedEditor();

    expect(result.current.name).toBe("Cholera response");
  });

  it("leaves the map list cached when a save fails", async () => {
    saveMapConfigMock.mockRejectedValueOnce(new Error("offline"));
    await _renderFailedEditor();

    expect(invalidateQueriesMock).not.toHaveBeenCalled();
  });

  it("reports a map config the schema rejects as a validation failure", async () => {
    saveMapConfigMock.mockRejectedValueOnce(_makeLegendKeyError());
    const { result } = await _renderFailedEditor();

    expect(result.current.saveFailureReason).toBe("validation");
  });

  it("reports a stale map revision as a conflict failure", async () => {
    const avaMap = createAvaMapFixture();
    saveMapConfigMock.mockRejectedValueOnce(
      new MapSaveConflictError(avaMap.id),
    );
    const { result } = await _renderFailedEditor(avaMap);

    expect(result.current.saveFailureReason).toBe("conflict");
  });

  it("reports any other save error as a network failure", async () => {
    saveMapConfigMock.mockRejectedValueOnce(new Error("offline"));
    const { result } = await _renderFailedEditor();

    expect(result.current.saveFailureReason).toBe("network");
  });

  it("logs a rejected map config with the issues the schema raised", async () => {
    const avaMap = createAvaMapFixture();
    const legendKeyError = _makeLegendKeyError();
    saveMapConfigMock.mockRejectedValueOnce(legendKeyError);
    await _renderFailedEditor(avaMap);

    expect(loggerErrorMock).toHaveBeenCalledWith(legendKeyError, {
      mapId: avaMap.id,
      failureReason: "validation",
      issues: [
        expect.objectContaining({
          code: "unrecognized_keys",
          keys: ["value"],
          path: ["entries", 0],
        }),
      ],
    });
  });

  it("logs a failed save with the map id and failure reason", async () => {
    const avaMap = createAvaMapFixture();
    const offlineError = new Error("offline");
    saveMapConfigMock.mockRejectedValueOnce(offlineError);
    await _renderFailedEditor(avaMap);

    expect(loggerErrorMock).toHaveBeenCalledWith(offlineError, {
      mapId: avaMap.id,
      failureReason: "network",
    });
  });

  it("clears the failure once a retried save succeeds", async () => {
    saveMapConfigMock.mockRejectedValueOnce(new Error("offline"));
    const { result } = await _renderFailedEditor();

    act(() => {
      result.current.saveNow();
    });
    await waitFor(() => {
      expect(result.current.saveState).toBe("saved");
    });
    expect(result.current.saveFailureReason).toBeUndefined();
  });

  it("clears the failure once a later edit saves", async () => {
    saveMapConfigMock.mockRejectedValueOnce(new Error("offline"));
    const { result } = await _renderFailedEditor();

    act(() => {
      result.current.updateName("Cholera response, week 2");
    });
    await waitFor(() => {
      expect(result.current.saveState).toBe("saved");
    });
    expect(result.current.saveFailureReason).toBeUndefined();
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
      expect(result.current.saveState).toBe("saved");
    });
    expect(result.current.saveFailureReason).toBeUndefined();
  });
});
