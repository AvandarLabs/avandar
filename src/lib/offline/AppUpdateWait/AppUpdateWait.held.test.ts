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

describe("AppUpdateWait held state and recovery", () => {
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

  it.each(["upload", "guard"])(
    "shows held at the tenth attempt for %s and resumes automatically",
    async (kind) => {
      let finishUpload = () => {};
      let busy = true;
      const guard = (event: Event) => {
        if (busy) {
          event.preventDefault();
        }
      };
      const { UploadsInProgress } =
        await import("@/lib/offline/UploadsInProgress/UploadsInProgress");
      const upload =
        kind === "upload"
          ? UploadsInProgress.track(
              new Promise<void>((resolve) => {
                finishUpload = resolve;
              }),
            )
          : undefined;
      if (kind === "guard") {
        window.addEventListener("beforeunload", guard);
      }
      AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
      await vi.advanceTimersByTimeAsync(5 * SECOND_MS + 8 * MINUTE_MS);
      expect(AppUpdateWait.getStatus()).toBe("waiting");
      await vi.advanceTimersByTimeAsync(MINUTE_MS);
      expect(AppUpdateWait.getStatus()).toBe("held");
      expect(reloadMock).not.toHaveBeenCalled();
      busy = false;
      finishUpload();
      await upload;
      await vi.advanceTimersByTimeAsync(MINUTE_MS);
      expect(reloadMock).toHaveBeenCalledTimes(1);
      window.removeEventListener("beforeunload", guard);
    },
  );

  it("remains waiting on the tenth attempt without work", async () => {
    fetchMock.mockResolvedValue({ ok: false });
    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(5 * SECOND_MS + 9 * MINUTE_MS);
    expect(fetchMock).toHaveBeenCalledTimes(10);
    expect(AppUpdateWait.getStatus()).toBe("waiting");
  });

  it.each(["reachability", "cleanup"])(
    "shows held when work begins during %s on attempt ten",
    async (stage) => {
      let finishStage = () => {};
      const pending = new Promise<void>((resolve) => {
        finishStage = resolve;
      });
      fetchMock.mockImplementation(() => {
        if (fetchMock.mock.calls.length < 10) {
          return Promise.resolve({ ok: false });
        }
        return stage === "reachability"
          ? pending.then(() => {
              return { ok: true };
            })
          : Promise.resolve({ ok: true });
      });
      if (stage === "cleanup") {
        unregisterMock.mockImplementation(() => {
          return pending.then(() => {
            return true;
          });
        });
      }
      AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
      await vi.advanceTimersByTimeAsync(5 * SECOND_MS + 9 * MINUTE_MS);
      const { UploadsInProgress } =
        await import("@/lib/offline/UploadsInProgress/UploadsInProgress");
      let finishUpload = () => {};
      const upload = UploadsInProgress.track(
        new Promise<void>((resolve) => {
          finishUpload = resolve;
        }),
      );
      finishStage();
      await vi.advanceTimersByTimeAsync(0);
      expect(AppUpdateWait.getStatus()).toBe("held");
      expect(reloadMock).not.toHaveBeenCalled();
      finishUpload();
      await upload;
      await vi.advanceTimersByTimeAsync(MINUTE_MS);
      expect(reloadMock).toHaveBeenCalledTimes(1);
    },
  );

  it("starts a new count after a manual retry is held on the page", async () => {
    const guard = (event: Event) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", guard);
    reloadMock.mockImplementation(() => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    });
    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(5 * SECOND_MS + 9 * MINUTE_MS);
    expect(AppUpdateWait.getStatus()).toBe("held");
    AppUpdateWait.tryAgain();
    await vi.advanceTimersByTimeAsync(8 * MINUTE_MS);
    expect(reloadMock).toHaveBeenCalledTimes(1);
    expect(AppUpdateWait.getStatus()).toBe("waiting");
    await vi.advanceTimersByTimeAsync(MINUTE_MS);
    expect(AppUpdateWait.getStatus()).toBe("held");
    window.removeEventListener("beforeunload", guard);
  });

  it("shows held at attempt ten while an earlier cleanup is pending", async () => {
    let finishCleanup = () => {};
    unregisterMock.mockImplementation(() => {
      return new Promise((resolve) => {
        finishCleanup = () => {
          return resolve(true);
        };
      });
    });
    fetchMock.mockImplementation(() => {
      return Promise.resolve({ ok: fetchMock.mock.calls.length >= 9 });
    });
    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(5 * SECOND_MS + 8 * MINUTE_MS);
    const { UploadsInProgress } =
      await import("@/lib/offline/UploadsInProgress/UploadsInProgress");
    let finishUpload = () => {};
    const upload = UploadsInProgress.track(
      new Promise<void>((resolve) => {
        finishUpload = resolve;
      }),
    );
    await vi.advanceTimersByTimeAsync(MINUTE_MS);
    expect(AppUpdateWait.getStatus()).toBe("held");
    finishCleanup();
    await vi.advanceTimersByTimeAsync(0);
    expect(reloadMock).not.toHaveBeenCalled();
    finishUpload();
    await upload;
  });

  it("keeps manual upload confirmation until a deferred unload", async () => {
    const { UploadsInProgress } =
      await import("@/lib/offline/UploadsInProgress/UploadsInProgress");
    let finishUpload = () => {};
    const upload = UploadsInProgress.track(
      new Promise<void>((resolve) => {
        finishUpload = resolve;
      }),
    );
    AppUpdateWait.tryAgain();
    await vi.advanceTimersByTimeAsync(0);
    expect(reloadMock).toHaveBeenCalledTimes(1);
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    const later = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(later);
    expect(later.defaultPrevented).toBe(false);
    finishUpload();
    await upload;
  });

  it("keeps counting in a live tab after a long suspension", async () => {
    fetchMock.mockResolvedValue({ ok: false });
    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(5 * SECOND_MS + 9 * MINUTE_MS);
    vi.setSystemTime(Date.now() + 4 * MINUTE_MS);
    await vi.advanceTimersByTimeAsync(20 * MINUTE_MS);
    expect(fetchMock).toHaveBeenCalledTimes(30);
    await vi.advanceTimersByTimeAsync(MINUTE_MS);
    expect(AppUpdateWait.getStatus()).toBe("stopped");
  });

  it("does not consume a deferred confirmation during a synthetic work probe", async () => {
    const { UploadsInProgress } =
      await import("@/lib/offline/UploadsInProgress/UploadsInProgress");
    AppUpdateWait.tryAgain();
    await vi.advanceTimersByTimeAsync(0);
    fetchMock.mockResolvedValue({ ok: false });
    await vi.advanceTimersByTimeAsync(MINUTE_MS);
    let finishUpload = () => {};
    const upload = UploadsInProgress.track(
      new Promise<void>((resolve) => {
        finishUpload = resolve;
      }),
    );
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    finishUpload();
    await upload;
  });

  it("starts a fresh count on a newly loaded page after the saved marker expires", async () => {
    fetchMock.mockResolvedValue({ ok: false });
    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(5 * SECOND_MS + 9 * MINUTE_MS);
    const saved = JSON.parse(sessionStorage.getItem("ava:app-update-wait")!);
    await _loadPage();
    vi.setSystemTime(saved.lastTriedAtMs + 4 * MINUTE_MS);
    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    expect(AppUpdateWait.getStatus()).toBe("waiting");
    await vi.advanceTimersByTimeAsync(5 * SECOND_MS);
    expect(
      JSON.parse(sessionStorage.getItem("ava:app-update-wait")!).tryCount,
    ).toBe(1);
  });

  it("never deletes precaches when a timed-out unregister resolves after going offline", async () => {
    let finishStalled = () => {};
    unregisterMock.mockImplementationOnce(() => {
      return new Promise((resolve) => {
        finishStalled = () => {
          return resolve(true);
        };
      });
    });

    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(5 * SECOND_MS + 10 * SECOND_MS);
    fetchMock.mockRejectedValue(new TypeError("offline"));
    finishStalled();
    await vi.advanceTimersByTimeAsync(0);

    expect(deleteCacheMock).not.toHaveBeenCalled();
    expect(reloadMock).not.toHaveBeenCalled();
  });

  it("retires a stalled cleanup so the next reachable automatic attempt succeeds once", async () => {
    let finishStalled = () => {};
    unregisterMock.mockImplementationOnce(() => {
      return new Promise((resolve) => {
        finishStalled = () => {
          return resolve(true);
        };
      });
    });

    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(5 * SECOND_MS + 10 * SECOND_MS);
    expect(reloadMock).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(50 * SECOND_MS);
    expect(unregisterMock).toHaveBeenCalledTimes(2);
    expect(deleteCacheMock).toHaveBeenCalledTimes(1);
    expect(reloadMock).toHaveBeenCalledTimes(1);

    finishStalled();
    await vi.advanceTimersByTimeAsync(0);
    expect(deleteCacheMock).toHaveBeenCalledTimes(1);
    expect(reloadMock).toHaveBeenCalledTimes(1);
  });

  it("reloads best-effort on manual Try again after a hung cleanup only when still reachable", async () => {
    unregisterMock.mockImplementation(() => {
      return new Promise(() => {});
    });

    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(5 * SECOND_MS + 30 * MINUTE_MS);
    expect(AppUpdateWait.getStatus()).toBe("stopped");
    expect(reloadMock).not.toHaveBeenCalled();

    // Unreachable after timeout: must not reload.
    fetchMock
      .mockResolvedValueOnce({ ok: true })
      .mockRejectedValueOnce(new TypeError("offline"));
    AppUpdateWait.tryAgain();
    await vi.advanceTimersByTimeAsync(10 * SECOND_MS);
    expect(reloadMock).not.toHaveBeenCalled();

    // Reachable before and after timeout: reloads once.
    fetchMock.mockResolvedValue({ ok: true });
    AppUpdateWait.tryAgain();
    await vi.advanceTimersByTimeAsync(10 * SECOND_MS);
    expect(reloadMock).toHaveBeenCalledTimes(1);
  });

  it.each(["reachability", "cleanup"])(
    "asks on retry after an earlier cancelled unload during %s",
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
      let finishUpload = () => {};
      const upload = UploadsInProgress.track(
        new Promise<void>((resolve) => {
          finishUpload = resolve;
        }),
      );
      const otherGuard = (event: Event) => {
        event.preventDefault();
      };
      window.addEventListener("beforeunload", otherGuard);
      AppUpdateWait.tryAgain();
      await vi.advanceTimersByTimeAsync(0);
      const earlier = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(earlier);
      expect(earlier.defaultPrevented).toBe(true);
      window.removeEventListener("beforeunload", otherGuard);
      finishStage();
      await vi.advanceTimersByTimeAsync(0);
      expect(reloadMock).toHaveBeenCalledTimes(1);
      const retry = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(retry);
      expect(retry.defaultPrevented).toBe(true);
      finishUpload();
      await upload;
    },
  );
});
