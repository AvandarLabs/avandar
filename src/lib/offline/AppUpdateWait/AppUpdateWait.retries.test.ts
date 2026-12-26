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

describe("AppUpdateWait retries and held state", () => {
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

  it.each(["reachability", "cleanup"])(
    "holds an automatic reload when an upload starts during %s",
    async (stage) => {
      let finishStage = () => {};
      const pending = new Promise<void>((resolve) => {
        finishStage = resolve;
      });
      if (stage === "reachability") {
        fetchMock.mockImplementation(() => {
          return pending.then(() => {
            return { ok: true };
          });
        });
      } else {
        unregisterMock.mockImplementation(() => {
          return pending.then(() => {
            return true;
          });
        });
      }
      const { UploadsInProgress } =
        await import("@/lib/offline/UploadsInProgress/UploadsInProgress");
      AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
      await vi.advanceTimersByTimeAsync(5 * SECOND_MS);
      let finishUpload = () => {};
      const upload = UploadsInProgress.track(
        new Promise<void>((resolve) => {
          finishUpload = resolve;
        }),
      );
      finishStage();
      await vi.advanceTimersByTimeAsync(0);
      expect(reloadMock).not.toHaveBeenCalled();
      if (stage === "reachability") {
        expect(unregisterMock).not.toHaveBeenCalled();
      }
      finishUpload();
      await upload;
      await vi.advanceTimersByTimeAsync(MINUTE_MS);
      expect(reloadMock).toHaveBeenCalledTimes(1);
    },
  );

  it("does not overlap or reload twice when trying manually during an automatic attempt", async () => {
    let finishFetch = () => {};
    fetchMock.mockImplementation(() => {
      return new Promise((resolve) => {
        finishFetch = () => {
          return resolve({ ok: true });
        };
      });
    });
    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(5 * SECOND_MS);
    AppUpdateWait.tryAgain();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    finishFetch();
    await vi.advanceTimersByTimeAsync(0);
    expect(reloadMock).toHaveBeenCalledTimes(1);
  });

  it("does not reload a stale automatic attempt after the wait stops", async () => {
    let finishFetch = () => {};
    fetchMock.mockImplementation(() => {
      return new Promise((resolve) => {
        finishFetch = () => {
          return resolve({ ok: true });
        };
      });
    });
    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(5 * SECOND_MS + 30 * MINUTE_MS);
    expect(AppUpdateWait.getStatus()).toBe("stopped");
    expect(fetchMock).toHaveBeenCalledTimes(30);
    finishFetch();
    await vi.advanceTimersByTimeAsync(0);
    expect(reloadMock).not.toHaveBeenCalled();
  });

  it("removes the upload confirmation if a manual attempt cannot reach the server", async () => {
    const { UploadsInProgress } =
      await import("@/lib/offline/UploadsInProgress/UploadsInProgress");
    let finishUpload = () => {};
    const upload = UploadsInProgress.track(
      new Promise<void>((resolve) => {
        finishUpload = resolve;
      }),
    );
    fetchMock.mockRejectedValue(new TypeError("offline"));
    AppUpdateWait.tryAgain();
    await vi.advanceTimersByTimeAsync(0);
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    finishUpload();
    await upload;
  });

  it("arms the manual upload confirmation after reachability succeeds", async () => {
    let finishFetch = () => {};
    fetchMock.mockImplementation(() => {
      return new Promise((resolve) => {
        finishFetch = () => {
          return resolve({ ok: true });
        };
      });
    });
    AppUpdateWait.tryAgain();
    await vi.advanceTimersByTimeAsync(SECOND_MS);
    const { UploadsInProgress } =
      await import("@/lib/offline/UploadsInProgress/UploadsInProgress");
    let finishUpload = () => {};
    const upload = UploadsInProgress.track(
      new Promise<void>((resolve) => {
        finishUpload = resolve;
      }),
    );
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    finishFetch();
    await vi.advanceTimersByTimeAsync(0);
    expect(reloadMock).toHaveBeenCalledTimes(1);
    const retry = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(retry);
    expect(retry.defaultPrevented).toBe(true);
    finishUpload();
    await upload;
  });

  it("retries after a stalled reachability check and ignores its late response", async () => {
    let finishStalled = () => {};
    fetchMock.mockImplementationOnce(() => {
      return new Promise((resolve) => {
        finishStalled = () => {
          return resolve({ ok: true });
        };
      });
    });
    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(5 * SECOND_MS + MINUTE_MS);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(reloadMock).toHaveBeenCalledTimes(1);
    finishStalled();
    await vi.advanceTimersByTimeAsync(0);
    expect(reloadMock).toHaveBeenCalledTimes(1);
  });

  it("starts a fresh manual round after stalled probes stop the wait", async () => {
    let finishFirst = () => {};
    fetchMock.mockImplementationOnce(() => {
      return new Promise((resolve) => {
        finishFirst = () => {
          return resolve({ ok: true });
        };
      });
    });
    fetchMock.mockImplementation(() => {
      return new Promise(() => {});
    });
    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(5 * SECOND_MS + 30 * MINUTE_MS);
    expect(AppUpdateWait.getStatus()).toBe("stopped");
    expect(fetchMock.mock.calls[0]![1].signal.aborted).toBe(true);
    fetchMock.mockResolvedValue({ ok: true });
    AppUpdateWait.tryAgain();
    await vi.advanceTimersByTimeAsync(0);
    expect(reloadMock).toHaveBeenCalledTimes(1);
    finishFirst();
    await vi.advanceTimersByTimeAsync(0);
    expect(reloadMock).toHaveBeenCalledTimes(1);
  });
  it.each([
    [
      "development",
      () => {
        vi.stubEnv("DEV", true);
      },
    ],
    [
      "desktop marker",
      () => {
        document.documentElement.dataset.avaPlatform = "desktop";
      },
    ],
    [
      "early Electrobun",
      () => {
        vi.stubGlobal("__electrobunWebviewId", 1);
      },
    ],
  ])("does not probe under %s", async (_label, configure) => {
    configure();
    readMainTableMock.mockRejectedValue(MAIN_TABLE_IS_MISSING);
    await AppUpdateWait.assertNotUpdating();
    await AppUpdateWait.checkForUpdate();
    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    expect(readMainTableMock).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    expect(AppUpdateWait.getStatus()).toBe("idle");
    delete document.documentElement.dataset.avaPlatform;
  });

  it("keeps the saved count and blocks registration when a resumed probe fails, then recovers when missing-table returns", async () => {
    sessionStorage.setItem(
      "ava:app-update-wait",
      JSON.stringify({ tryCount: 3, lastTriedAtMs: Date.now() }),
    );
    const registerCallback = vi.fn();
    readMainTableMock.mockRejectedValue(new TypeError("Failed to fetch"));

    AppUpdateWait.runOnceOver(registerCallback);
    AppUpdateWait.resume();
    // Second call simulates React StrictMode double effect.
    AppUpdateWait.resume();
    await vi.advanceTimersByTimeAsync(0);

    expect(readMainTableMock).toHaveBeenCalledTimes(1);
    expect(AppUpdateWait.getStatus()).toBe("idle");

    await vi.advanceTimersByTimeAsync(MINUTE_MS);
    expect(registerCallback).not.toHaveBeenCalled();
    expect(
      JSON.parse(sessionStorage.getItem("ava:app-update-wait")!).tryCount,
    ).toBe(4);
    expect(readMainTableMock).toHaveBeenCalledTimes(2);

    readMainTableMock.mockRejectedValue(MAIN_TABLE_IS_MISSING);
    window.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(0);

    expect(AppUpdateWait.getStatus()).toBe("waiting");
    expect(registerCallback).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(MINUTE_MS);
    expect(reloadMock).toHaveBeenCalledTimes(1);
    expect(
      JSON.parse(sessionStorage.getItem("ava:app-update-wait")!).tryCount,
    ).toBe(5);
  });

  it("releases deferred registration once a resumed wait confirms compatibility", async () => {
    sessionStorage.setItem(
      "ava:app-update-wait",
      JSON.stringify({ tryCount: 3, lastTriedAtMs: Date.now() }),
    );
    const registerCallback = vi.fn();
    readMainTableMock.mockRejectedValueOnce(new TypeError("503"));

    AppUpdateWait.runOnceOver(registerCallback);
    AppUpdateWait.resume();
    await vi.advanceTimersByTimeAsync(MINUTE_MS);

    expect(registerCallback).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem("ava:app-update-wait")).toBeNull();
  });

  it("bounds inconclusive resume retries at 30 tries without resetting the count", async () => {
    sessionStorage.setItem(
      "ava:app-update-wait",
      JSON.stringify({ tryCount: 28, lastTriedAtMs: Date.now() }),
    );
    const registerCallback = vi.fn();
    readMainTableMock.mockRejectedValue(new TypeError("offline"));

    AppUpdateWait.runOnceOver(registerCallback);
    AppUpdateWait.resume();
    await vi.advanceTimersByTimeAsync(5 * MINUTE_MS);

    expect(readMainTableMock).toHaveBeenCalledTimes(3);
    expect(registerCallback).not.toHaveBeenCalled();
    expect(
      JSON.parse(sessionStorage.getItem("ava:app-update-wait")!).tryCount,
    ).toBe(30);
  });

  it("keeps a fresh tab on the existing error path when a network error occurs", async () => {
    readMainTableMock.mockRejectedValue(new TypeError("Failed to fetch"));
    const registerCallback = vi.fn();

    AppUpdateWait.runOnceOver(registerCallback);
    AppUpdateWait.resume();
    await AppUpdateWait.checkForUpdate();
    await vi.advanceTimersByTimeAsync(MINUTE_MS);

    expect(registerCallback).toHaveBeenCalledTimes(1);
    expect(AppUpdateWait.getStatus()).toBe("idle");
    expect(reloadMock).not.toHaveBeenCalled();
  });

  it("shares one in-flight main-table probe across concurrent checkForUpdate calls", async () => {
    let rejectRead: (error: unknown) => void = () => {};
    readMainTableMock.mockReturnValue(
      new Promise((_resolve, reject) => {
        rejectRead = reject;
      }),
    );

    const first = AppUpdateWait.checkForUpdate();
    const second = AppUpdateWait.checkForUpdate();
    expect(readMainTableMock).toHaveBeenCalledTimes(1);

    rejectRead(MAIN_TABLE_IS_MISSING);
    await Promise.all([first, second]);
    expect(AppUpdateWait.getStatus()).toBe("waiting");
  });
});
