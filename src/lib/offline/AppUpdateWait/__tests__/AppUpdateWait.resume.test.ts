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

function _seedSavedWait({
  tryCount,
  ageMs = 0,
}: {
  tryCount: number;
  ageMs?: number;
}): void {
  sessionStorage.setItem(
    "ava:app-update-wait",
    JSON.stringify({ tryCount, lastTriedAtMs: Date.now() - ageMs }),
  );
}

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
    readMainTableMock.mockImplementationOnce(() => {
      throw new Error("builder failure");
    });
    await expect(AppUpdateWait.assertNotUpdating()).resolves.toBeUndefined();
    expect(AppUpdateWait.getStatus()).toBe("idle");
    readMainTableMock.mockRejectedValueOnce(MAIN_TABLE_IS_MISSING);
    await expect(AppUpdateWait.assertNotUpdating()).rejects.toBe(
      MAIN_TABLE_IS_MISSING,
    );
  });

  it("retries a synchronously failing resumed probe", async () => {
    _seedSavedWait({ tryCount: 3 });
    const callback = vi.fn();
    readMainTableMock
      .mockImplementationOnce(() => {
        throw new Error("builder failure");
      })
      .mockResolvedValueOnce({ data: [] });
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
  it("enters stopped after try 30 fails inconclusively and never restarts automatically on reconnect past marker expiry", async () => {
    _seedSavedWait({ tryCount: 28 });
    const registerCallback = vi.fn();
    readMainTableMock.mockRejectedValue(new TypeError("offline"));

    AppUpdateWait.runOnceOver(registerCallback);
    AppUpdateWait.resume();
    // Advance past try 29 (60s), try 30 (120s), and the 3-minute marker
    // expiry (301s).
    await vi.advanceTimersByTimeAsync(301 * SECOND_MS);

    expect(AppUpdateWait.getStatus()).toBe("stopped");
    expect(registerCallback).not.toHaveBeenCalled();
    expect(readMainTableMock).toHaveBeenCalledTimes(3);

    readMainTableMock.mockRejectedValue(MAIN_TABLE_IS_MISSING);
    window.dispatchEvent(new Event("online"));
    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(MINUTE_MS);

    expect(reloadMock).not.toHaveBeenCalled();
    expect(AppUpdateWait.getStatus()).toBe("stopped");
    expect(
      JSON.parse(sessionStorage.getItem("ava:app-update-wait")!).tryCount,
    ).toBe(30);

    AppUpdateWait.tryAgain();
    await vi.advanceTimersByTimeAsync(0);
    expect(AppUpdateWait.getStatus()).toBe("waiting");
    expect(
      JSON.parse(sessionStorage.getItem("ava:app-update-wait")!).tryCount,
    ).toBe(1);
    expect(reloadMock).toHaveBeenCalledTimes(1);
  });

  it("enters stopped immediately when a resumed wait already at count 30 gets an inconclusive probe", async () => {
    _seedSavedWait({ tryCount: 30 });
    const registerCallback = vi.fn();
    readMainTableMock.mockRejectedValue(new TypeError("offline"));

    AppUpdateWait.runOnceOver(registerCallback);
    AppUpdateWait.resume();
    await vi.advanceTimersByTimeAsync(0);

    expect(AppUpdateWait.getStatus()).toBe("stopped");
    expect(registerCallback).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("uses the authoritative in-memory count in reportError after storage expires on a live tab", async () => {
    _seedSavedWait({ tryCount: 10 });
    readMainTableMock.mockRejectedValue(new TypeError("offline"));

    AppUpdateWait.resume();
    await vi.advanceTimersByTimeAsync(0);
    // Simulate marker expiry in storage while the live tab still holds
    // count 10.
    sessionStorage.setItem(
      "ava:app-update-wait",
      JSON.stringify({
        tryCount: 10,
        lastTriedAtMs: Date.now() - 4 * MINUTE_MS,
      }),
    );

    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    expect(AppUpdateWait.getStatus()).toBe("waiting");
    await vi.advanceTimersByTimeAsync(5 * SECOND_MS);
    expect(reloadMock).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(55 * SECOND_MS);
    expect(reloadMock).toHaveBeenCalledTimes(1);
    expect(
      JSON.parse(sessionStorage.getItem("ava:app-update-wait")!).tryCount,
    ).toBe(11);
  });
  it("advances counts on 60-second deadlines even when online events fire every 50 seconds", async () => {
    _seedSavedWait({ tryCount: 28 });
    readMainTableMock.mockRejectedValue(new TypeError("offline"));

    AppUpdateWait.resume();
    await vi.advanceTimersByTimeAsync(50 * SECOND_MS);
    window.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(0);
    expect(
      JSON.parse(sessionStorage.getItem("ava:app-update-wait")!).tryCount,
    ).toBe(28);

    await vi.advanceTimersByTimeAsync(10 * SECOND_MS);
    expect(
      JSON.parse(sessionStorage.getItem("ava:app-update-wait")!).tryCount,
    ).toBe(29);

    await vi.advanceTimersByTimeAsync(40 * SECOND_MS);
    window.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(0);
    expect(
      JSON.parse(sessionStorage.getItem("ava:app-update-wait")!).tryCount,
    ).toBe(29);

    await vi.advanceTimersByTimeAsync(20 * SECOND_MS);
    expect(
      JSON.parse(sessionStorage.getItem("ava:app-update-wait")!).tryCount,
    ).toBe(30);
    expect(AppUpdateWait.getStatus()).toBe("stopped");
  });

  it("advances the count once and shares the in-flight probe when an online check spans the minute tick", async () => {
    _seedSavedWait({ tryCount: 28 });
    let rejectPending: (error: unknown) => void = () => {};
    readMainTableMock
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockImplementationOnce(() => {
        return new Promise((_resolve, reject) => {
          rejectPending = reject;
        });
      })
      .mockRejectedValue(new TypeError("offline"));

    AppUpdateWait.resume();
    await vi.advanceTimersByTimeAsync(55 * SECOND_MS);
    window.dispatchEvent(new Event("online"));
    expect(readMainTableMock).toHaveBeenCalledTimes(2);

    // Cross the 60s minute tick while the online probe is still pending.
    await vi.advanceTimersByTimeAsync(5 * SECOND_MS);
    expect(
      JSON.parse(sessionStorage.getItem("ava:app-update-wait")!).tryCount,
    ).toBe(29);
    expect(readMainTableMock).toHaveBeenCalledTimes(2);

    // Settle the spanning probe at 63s: next minute tick must remain at 120s.
    await vi.advanceTimersByTimeAsync(3 * SECOND_MS);
    rejectPending(new TypeError("offline"));
    await vi.advanceTimersByTimeAsync(0);
    expect(
      JSON.parse(sessionStorage.getItem("ava:app-update-wait")!).tryCount,
    ).toBe(29);

    await vi.advanceTimersByTimeAsync(57 * SECOND_MS);
    expect(
      JSON.parse(sessionStorage.getItem("ava:app-update-wait")!).tryCount,
    ).toBe(30);
    expect(AppUpdateWait.getStatus()).toBe("stopped");
  });
  it.each([
    ["missing", MAIN_TABLE_IS_MISSING],
    ["unreachable", new TypeError("Failed to fetch")],
  ])(
    "withholds registration and preserves the marker when runOnceOver runs without resume() and the table is %s",
    async (_label, error) => {
      _seedSavedWait({ tryCount: 3 });
      const registerCallback = vi.fn();
      readMainTableMock.mockRejectedValue(error);

      AppUpdateWait.runOnceOver(registerCallback);
      await vi.advanceTimersByTimeAsync(61 * SECOND_MS);

      expect(readMainTableMock).toHaveBeenCalled();
      expect(registerCallback).not.toHaveBeenCalled();
      expect(sessionStorage.getItem("ava:app-update-wait")).not.toBeNull();
    },
  );

  it("registers once after the quiet window when runOnceOver runs without resume() and the table is confirmed present", async () => {
    _seedSavedWait({ tryCount: 3 });
    const registerCallback = vi.fn();
    readMainTableMock.mockResolvedValue({ data: [] });

    AppUpdateWait.runOnceOver(registerCallback);
    await vi.advanceTimersByTimeAsync(59 * SECOND_MS);
    expect(registerCallback).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(2 * SECOND_MS);
    expect(readMainTableMock).toHaveBeenCalledTimes(1);
    expect(registerCallback).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem("ava:app-update-wait")).toBeNull();
  });
  it("withholds registration when runOnceOver is called after a pending resume's marker expires", async () => {
    _seedSavedWait({ tryCount: 3, ageMs: 179 * SECOND_MS });
    let rejectRead: (error: unknown) => void = () => {};
    readMainTableMock.mockImplementationOnce(() => {
      return new Promise((_resolve, reject) => {
        rejectRead = reject;
      });
    });
    const registerCallback = vi.fn();
    AppUpdateWait.resume();
    await vi.advanceTimersByTimeAsync(2 * SECOND_MS);
    AppUpdateWait.runOnceOver(registerCallback);
    expect(registerCallback).not.toHaveBeenCalled();
    rejectRead(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(0);
    expect(AppUpdateWait.getStatus()).toBe("waiting");
    expect(registerCallback).not.toHaveBeenCalled();
  });

  it("makes one consistent decision when the clock crosses marker expiry during a single runOnceOver call", async () => {
    const startMs = Date.now();
    _seedSavedWait({ tryCount: 3, ageMs: 179_999 });
    const nowSpy = vi
      .spyOn(Date, "now")
      .mockReturnValueOnce(startMs)
      .mockReturnValue(startMs + 1);
    const registerCallback = vi.fn();
    readMainTableMock.mockResolvedValueOnce({ data: [] });
    try {
      AppUpdateWait.runOnceOver(registerCallback);
    } finally {
      nowSpy.mockRestore();
    }
    await vi.advanceTimersByTimeAsync(61 * SECOND_MS);
    expect(readMainTableMock).toHaveBeenCalledTimes(1);
    expect(registerCallback).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem("ava:app-update-wait")).toBeNull();
  });

  it("registers immediately with no probe when a first load finds an already-expired marker", () => {
    _seedSavedWait({ tryCount: 3, ageMs: 180 * SECOND_MS });
    const registerCallback = vi.fn();
    AppUpdateWait.runOnceOver(registerCallback);
    expect(registerCallback).toHaveBeenCalledTimes(1);
    expect(readMainTableMock).not.toHaveBeenCalled();
  });

  it("withholds registration when status is already waiting after the marker expires", () => {
    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    _seedSavedWait({ tryCount: 1, ageMs: 180 * SECOND_MS });
    const registerCallback = vi.fn();
    AppUpdateWait.runOnceOver(registerCallback);
    expect(registerCallback).not.toHaveBeenCalled();
  });
});
