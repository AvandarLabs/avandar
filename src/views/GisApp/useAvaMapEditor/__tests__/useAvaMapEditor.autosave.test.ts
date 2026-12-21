// @vitest-environment happy-dom
import { noop, sleep } from "@avandar/utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@/test-utils";
import {
  createAvaMapFixture,
  invalidateQueriesMock,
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

describe("useAvaMapEditor autosave", () => {
  beforeEach(() => {
    resetEditorMocks();
  });
  it("initializes the editor from the persisted map", () => {
    const avaMap = createAvaMapFixture();
    const { result } = renderHook(() => {
      return useAvaMapEditor(avaMap);
    });

    expect(result.current.name).toBe(avaMap.name);
    expect(result.current.mapConfig).toBe(avaMap.config);
    expect(result.current.mapConfig.layers[0]?.name).toBe("Persisted layer");
  });

  it("starts saved and goes unsaved on the first edit", () => {
    const { result } = renderHook(() => {
      return useAvaMapEditor(createAvaMapFixture());
    });

    expect(result.current.saveStatus.saveState).toBe("saved");
    act(() => {
      result.current.updateName("Cholera response");
    });
    expect(result.current.saveStatus.saveState).toBe("unsaved");
  });

  it("saves once for a burst of edits", async () => {
    const { result } = renderHook(() => {
      return useAvaMapEditor(createAvaMapFixture());
    });

    act(() => {
      result.current.updateName("One");
      result.current.updateName("Two");
      result.current.updateName("Three");
    });
    await waitFor(() => {
      expect(result.current.saveStatus.saveState).toBe("saved");
    });

    expect(saveMapConfigMock).toHaveBeenCalledTimes(1);
    expect(saveMapConfigMock.mock.calls[0]?.[0]?.name).toBe("Three");
    expect(invalidateQueriesMock).toHaveBeenCalledWith({
      queryKey: ["AvaMap", "getAll"],
    });
  });

  it("passes the persisted revision and uses the returned revision for queued saves", async () => {
    const releaseSaves: Array<() => void> = [];
    saveMapConfigMock.mockImplementation((params: { mapId: AvaMap.Id }) => {
      return new Promise<AvaMap.T>((resolve) => {
        releaseSaves.push(() => {
          resolve({
            ...createAvaMapFixture(),
            id: params.mapId,
            updatedAt: `2026-08-14T00:0${releaseSaves.length}:00.000Z`,
          });
        });
      });
    });
    const avaMap = createAvaMapFixture();
    const { result } = renderHook(() => {
      return useAvaMapEditor(avaMap);
    });

    act(() => {
      result.current.updateName("First revision");
      result.current.saveNow();
    });
    act(() => {
      result.current.updateName("Latest revision");
      result.current.saveNow();
    });

    expect(saveMapConfigMock.mock.calls[0]?.[0]?.expectedUpdatedAt).toBe(
      avaMap.updatedAt,
    );
    await act(async () => {
      releaseSaves[0]?.();
    });
    expect(saveMapConfigMock.mock.calls[1]?.[0]?.expectedUpdatedAt).toBe(
      "2026-08-14T00:01:00.000Z",
    );
    await act(async () => {
      releaseSaves[1]?.();
    });
  });

  it("goes back to unsaved when an edit lands during a save", async () => {
    let releaseSave = noop;
    saveMapConfigMock.mockImplementationOnce(async () => {
      await new Promise<void>((resolve) => {
        releaseSave = resolve;
      });
    });
    const { result } = renderHook(() => {
      return useAvaMapEditor(createAvaMapFixture());
    });

    act(() => {
      result.current.updateName("One");
    });
    await waitFor(() => {
      expect(result.current.saveStatus.saveState).toBe("saving");
    });
    act(() => {
      result.current.updateName("Two");
    });
    act(() => {
      releaseSave();
    });
    await waitFor(() => {
      expect(result.current.saveStatus.saveState).toBe("unsaved");
    });
  });

  it("serializes saves and persists the latest queued revision", async () => {
    const releaseSaves: Array<() => void> = [];
    saveMapConfigMock.mockImplementation(() => {
      return new Promise<void>((resolve) => {
        releaseSaves.push(resolve);
      });
    });
    const { result } = renderHook(() => {
      return useAvaMapEditor(createAvaMapFixture());
    });

    act(() => {
      result.current.updateName("First revision");
      result.current.saveNow();
    });
    expect(saveMapConfigMock).toHaveBeenCalledTimes(1);

    act(() => {
      result.current.updateName("Latest revision");
      result.current.saveNow();
    });
    expect(saveMapConfigMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      releaseSaves[0]?.();
    });
    expect(saveMapConfigMock).toHaveBeenCalledTimes(2);
    expect(saveMapConfigMock.mock.calls[1]?.[0]?.name).toBe("Latest revision");

    await act(async () => {
      releaseSaves[1]?.();
    });
    expect(result.current.saveStatus.saveState).toBe("saved");
  });

  it("cancels the pending autosave when saveNow persists the revision", async () => {
    const { result } = renderHook(() => {
      return useAvaMapEditor(createAvaMapFixture());
    });

    act(() => {
      result.current.updateName("Immediate revision");
      result.current.saveNow();
    });
    await waitFor(() => {
      expect(result.current.saveStatus.saveState).toBe("saved");
    });

    await act(async () => {
      await sleep(850);
    });
    expect(saveMapConfigMock).toHaveBeenCalledTimes(1);
  });

  it("flushes the latest pending edit on unmount", async () => {
    let releaseSave = noop;
    saveMapConfigMock.mockImplementationOnce(() => {
      return new Promise<void>((resolve) => {
        releaseSave = resolve;
      });
    });
    const avaMap = createAvaMapFixture();
    const { result, unmount } = renderHook(() => {
      return useAvaMapEditor(avaMap);
    });

    act(() => {
      result.current.updateName("Navigation revision");
    });
    unmount();

    expect(saveMapConfigMock).toHaveBeenCalledTimes(1);
    expect(saveMapConfigMock).toHaveBeenCalledWith({
      mapId: avaMap.id,
      name: "Navigation revision",
      mapConfig: avaMap.config,
      expectedUpdatedAt: avaMap.updatedAt,
    });

    await act(async () => {
      releaseSave();
    });
  });
});
