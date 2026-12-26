// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppUpdateWait as AppUpdateWaitModule } from "@/lib/offline/AppUpdateWait/AppUpdateWait";

const { readMainTableMock, abortSignalMock } = vi.hoisted(() => {
  return { readMainTableMock: vi.fn(), abortSignalMock: vi.fn() };
});

vi.mock("$/db/supabase/AvaSupabase", () => {
  const query = {
    from: () => {
      return query;
    },
    select: () => {
      return query;
    },
    limit: () => {
      return query;
    },
    abortSignal: (signal: AbortSignal) => {
      abortSignalMock(signal);
      return query;
    },
    throwOnError: readMainTableMock,
  };
  return {
    AvaSupabase: {
      db: () => {
        return query;
      },
    },
  };
});

const SECOND_MS = 1_000;
const MINUTE_MS = 60 * SECOND_MS;
const APP_FILES_CACHE = "workbox-precache-v2-https://avandar.test/";
const MAIN_TABLE_IS_MISSING = Object.assign(
  new Error("Could not find the table 'public.dashboards' in the schema cache"),
  { code: "PGRST205" },
);

describe("AppUpdateWait resumed probes", () => {
  let reloadMock: ReturnType<typeof vi.fn>;
  let fetchMock: ReturnType<typeof vi.fn>;
  let unregisterMock: ReturnType<typeof vi.fn>;
  let deleteCacheMock: ReturnType<typeof vi.fn>;
  let AppUpdateWait: typeof AppUpdateWaitModule;

  async function _loadPage(): Promise<void> {
    vi.clearAllTimers();
    vi.resetModules();
    ({ AppUpdateWait } =
      await import("@/lib/offline/AppUpdateWait/AppUpdateWait"));
  }

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.stubEnv("DEV", false);
    sessionStorage.clear();
    readMainTableMock.mockReset().mockResolvedValue({ data: [] });
    abortSignalMock.mockReset();
    reloadMock = vi.fn();
    fetchMock = vi.fn().mockResolvedValue({ ok: true });
    unregisterMock = vi.fn().mockResolvedValue(true);
    deleteCacheMock = vi.fn().mockResolvedValue(true);
    vi.stubGlobal("location", { ...window.location, reload: reloadMock });
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("navigator", {
      serviceWorker: {
        getRegistrations: vi
          .fn()
          .mockResolvedValue([{ unregister: unregisterMock }]),
      },
    });
    vi.stubGlobal("caches", {
      keys: vi.fn().mockResolvedValue([APP_FILES_CACHE, "webllm/model"]),
      delete: deleteCacheMock,
    });
    await _loadPage();
  });

  afterEach(() => {
    window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("handles synchronous builder failures and permits subsequent probes", async () => {
    readMainTableMock.mockImplementationOnce(() => { throw new Error("builder failure"); });
    await expect(AppUpdateWait.assertNotUpdating()).resolves.toBeUndefined();
    expect(AppUpdateWait.getStatus()).toBe("idle");
    readMainTableMock.mockRejectedValueOnce(MAIN_TABLE_IS_MISSING);
    await expect(AppUpdateWait.assertNotUpdating()).rejects.toBe(MAIN_TABLE_IS_MISSING);
  });

  it("retries a synchronously failing resumed probe", async () => {
    sessionStorage.setItem("ava:app-update-wait", JSON.stringify({ tryCount: 3, lastTriedAtMs: Date.now() }));
    const callback = vi.fn();
    readMainTableMock.mockImplementationOnce(() => { throw new Error("builder failure"); }).mockResolvedValueOnce({ data: [] });
    AppUpdateWait.runOnceOver(callback);
    AppUpdateWait.resume();
    await vi.advanceTimersByTimeAsync(0);
    expect(callback).not.toHaveBeenCalled();
    expect(readMainTableMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(MINUTE_MS);
    expect(readMainTableMock).toHaveBeenCalledTimes(2);
    expect(callback).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem("ava:app-update-wait")).toBeNull();
  });
});
