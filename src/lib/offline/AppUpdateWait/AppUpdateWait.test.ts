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

describe("AppUpdateWait", () => {
  let reloadMock: ReturnType<typeof vi.fn>;
  let fetchMock: ReturnType<typeof vi.fn>;
  let unregisterMock: ReturnType<typeof vi.fn>;
  let deleteCacheMock: ReturnType<typeof vi.fn>;
  let AppUpdateWait: typeof AppUpdateWaitModule;

  /** Loads the module again, which is what a page load does to its state. */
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

  it("starts waiting when the main table turns out to be missing", async () => {
    readMainTableMock.mockRejectedValue(MAIN_TABLE_IS_MISSING);

    await AppUpdateWait.checkForUpdate();

    expect(AppUpdateWait.getStatus()).toBe("waiting");
  });

  it.each([
    ["answers", undefined],
    ["cannot be reached", new TypeError("Failed to fetch")],
  ])("stays idle when the main table %s", async (_name, error) => {
    if (error) {
      readMainTableMock.mockRejectedValue(error);
    }

    await AppUpdateWait.checkForUpdate();
    await expect(AppUpdateWait.assertNotUpdating()).resolves.toBeUndefined();

    expect(AppUpdateWait.getStatus()).toBe("idle");
  });

  it("propagates a missing-table answer and clears the probe timer", async () => {
    readMainTableMock.mockRejectedValue(MAIN_TABLE_IS_MISSING);

    await expect(AppUpdateWait.assertNotUpdating()).rejects.toBe(MAIN_TABLE_IS_MISSING);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("abandons and aborts a stalled main-table probe", async () => {
    readMainTableMock.mockReturnValue(new Promise(() => {}));
    let finished = false;
    const probe = AppUpdateWait.assertNotUpdating().then(() => {
      finished = true;
    });

    await vi.advanceTimersByTimeAsync(10 * SECOND_MS);

    expect(finished).toBe(true);
    expect(abortSignalMock).toHaveBeenCalledTimes(1);
    expect(abortSignalMock.mock.calls[0]?.[0].aborted).toBe(true);
    await probe;
  });

  it("ignores a missing-table answer that arrives after the timeout", async () => {
    let rejectRead: (error: unknown) => void = () => {};
    readMainTableMock.mockReturnValue(new Promise((_resolve, reject) => {
      rejectRead = reject;
    }));
    const probe = AppUpdateWait.checkForUpdate();

    await vi.advanceTimersByTimeAsync(10 * SECOND_MS);
    await probe;
    rejectRead(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(0);

    expect(AppUpdateWait.getStatus()).toBe("idle");
  });

  it("goes on waiting after a reload that fails on nothing by itself", async () => {
    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(5 * SECOND_MS);
    await _loadPage();
    readMainTableMock.mockRejectedValue(MAIN_TABLE_IS_MISSING);

    AppUpdateWait.resume();
    await vi.advanceTimersByTimeAsync(0);
    expect(AppUpdateWait.getStatus()).toBe("waiting");

    await vi.advanceTimersByTimeAsync(MINUTE_MS);
    expect(reloadMock).toHaveBeenCalledTimes(2);
  });

  it("does not ask for the main table on an ordinary page load", () => {
    AppUpdateWait.resume();

    expect(readMainTableMock).not.toHaveBeenCalled();
  });

  it("leaves the reload to the person when tries cannot be counted", async () => {
    vi.stubGlobal("sessionStorage", {
      getItem: () => {
        return null;
      },
      setItem: () => {
        throw new Error("Storage is not available");
      },
    });

    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(5 * SECOND_MS);

    expect(AppUpdateWait.getStatus()).toBe("stopped");
    expect(reloadMock).not.toHaveBeenCalled();
  });

  it("stays idle for an ordinary error", async () => {
    AppUpdateWait.reportError(new TypeError("Failed to fetch"));
    await vi.advanceTimersByTimeAsync(2 * MINUTE_MS);

    expect(AppUpdateWait.getStatus()).toBe("idle");
    expect(reloadMock).not.toHaveBeenCalled();
  });

  it("clears the saved copy, then reloads, five seconds after the first report", async () => {
    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    expect(AppUpdateWait.getStatus()).toBe("waiting");

    await vi.advanceTimersByTimeAsync(4 * SECOND_MS);
    expect(reloadMock).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(SECOND_MS);
    expect(unregisterMock).toHaveBeenCalledTimes(1);
    expect(deleteCacheMock.mock.calls).toEqual([[APP_FILES_CACHE]]);
    expect(reloadMock).toHaveBeenCalledTimes(1);
    expect(deleteCacheMock.mock.invocationCallOrder[0]).toBeLessThan(
      reloadMock.mock.invocationCallOrder[0]!,
    );
  });

  it("waits a minute between later tries", async () => {
    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(5 * SECOND_MS);
    await _loadPage();
    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);

    await vi.advanceTimersByTimeAsync(59 * SECOND_MS);
    expect(reloadMock).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(SECOND_MS);
    expect(reloadMock).toHaveBeenCalledTimes(2);
  });

  it("stops after 30 tries, and starts another 30 on request", async () => {
    for (let tryNumber = 1; tryNumber <= 30; tryNumber += 1) {
      AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
      await vi.advanceTimersByTimeAsync(MINUTE_MS);
      await _loadPage();
    }
    expect(reloadMock).toHaveBeenCalledTimes(30);

    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    expect(AppUpdateWait.getStatus()).toBe("stopped");
    await vi.advanceTimersByTimeAsync(2 * MINUTE_MS);
    expect(reloadMock).toHaveBeenCalledTimes(30);

    AppUpdateWait.tryAgain();
    await vi.advanceTimersByTimeAsync(0);
    expect(AppUpdateWait.getStatus()).toBe("waiting");
    expect(reloadMock).toHaveBeenCalledTimes(31);
  });

  it("holds the reload while the page is still saving something", async () => {
    let isSaving = true;
    const guard = (event: Event) => {
      if (isSaving) {
        event.preventDefault();
      }
    };
    window.addEventListener("beforeunload", guard);

    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(5 * SECOND_MS);
    expect(reloadMock).not.toHaveBeenCalled();
    expect(unregisterMock).not.toHaveBeenCalled();

    isSaving = false;
    await vi.advanceTimersByTimeAsync(MINUTE_MS);
    expect(reloadMock).toHaveBeenCalledTimes(1);
    window.removeEventListener("beforeunload", guard);
  });

  it("holds the reload while a file is being uploaded", async () => {
    const { UploadsInProgress } =
      await import("@/lib/offline/UploadsInProgress/UploadsInProgress");
    let finishUpload = () => {};
    const upload = UploadsInProgress.track(
      new Promise<void>((resolve) => {
        finishUpload = resolve;
      }),
    );

    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(5 * SECOND_MS);
    expect(reloadMock).not.toHaveBeenCalled();

    finishUpload();
    await upload;
    await vi.advanceTimersByTimeAsync(MINUTE_MS);
    expect(reloadMock).toHaveBeenCalledTimes(1);
  });

  it("lets the browser ask before a new round interrupts an upload", async () => {
    const { UploadsInProgress } =
      await import("@/lib/offline/UploadsInProgress/UploadsInProgress");
    void UploadsInProgress.track(new Promise<void>(() => {}));
    const leave = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(leave()).toBe(false);

    AppUpdateWait.tryAgain();
    await vi.advanceTimersByTimeAsync(0);

    expect(leave()).toBe(true);
    // Staying on the page does not make later visits to other pages ask.
    expect(leave()).toBe(false);
  });

  it("offers the button after 30 minutes of unfinished work", async () => {
    const guard = (event: Event) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", guard);

    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(5 * SECOND_MS + 30 * MINUTE_MS);

    expect(AppUpdateWait.getStatus()).toBe("stopped");
    expect(reloadMock).not.toHaveBeenCalled();
    window.removeEventListener("beforeunload", guard);
  });

  it("keeps the saved copy while the server cannot be reached", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(5 * SECOND_MS);

    expect(deleteCacheMock).not.toHaveBeenCalled();
    expect(reloadMock).not.toHaveBeenCalled();
  });

  it("runs a callback at once when no update is being waited out", () => {
    const callback = vi.fn();

    AppUpdateWait.runOnceOver(callback);

    expect(callback).toHaveBeenCalledTimes(1);
  });

  it("postpones a callback until a reloaded page works for a minute", async () => {
    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(5 * SECOND_MS);
    await _loadPage();
    const callback = vi.fn();

    AppUpdateWait.runOnceOver(callback);
    await vi.advanceTimersByTimeAsync(59 * SECOND_MS);
    expect(callback).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(SECOND_MS);
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it("never runs a postponed callback while the update goes on", async () => {
    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(5 * SECOND_MS);
    await _loadPage();
    const callback = vi.fn();

    AppUpdateWait.runOnceOver(callback);
    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(MINUTE_MS);

    expect(callback).not.toHaveBeenCalled();
  });

  it.each(["reachability", "cleanup"])(
    "holds an automatic reload when an upload starts during %s",
    async (stage) => {
      let finishStage = () => {};
      const pending = new Promise<void>((resolve) => {
        finishStage = resolve;
      });
      if (stage === "reachability") {
        fetchMock.mockImplementation(() => pending.then(() => ({ ok: true })));
      } else {
        unregisterMock.mockImplementation(() => pending.then(() => true));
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
        finishFetch = () => resolve({ ok: true });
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
        finishFetch = () => resolve({ ok: true });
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
        finishFetch = () => resolve({ ok: true });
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
        finishStalled = () => resolve({ ok: true });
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
        finishFirst = () => resolve({ ok: true });
      });
    });
    fetchMock.mockImplementation(() => new Promise(() => {}));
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
          ? pending.then(() => ({ ok: true }))
          : Promise.resolve({ ok: true });
      });
      if (stage === "cleanup") {
        unregisterMock.mockImplementation(() => pending.then(() => true));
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
      return new Promise((resolve) => { finishCleanup = () => resolve(true); });
    });
    fetchMock.mockImplementation(() => {
      return Promise.resolve({ ok: fetchMock.mock.calls.length >= 9 });
    });
    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(5 * SECOND_MS + 8 * MINUTE_MS);
    const { UploadsInProgress } =
      await import("@/lib/offline/UploadsInProgress/UploadsInProgress");
    let finishUpload = () => {};
    const upload = UploadsInProgress.track(new Promise<void>((resolve) => {
      finishUpload = resolve;
    }));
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
    const upload = UploadsInProgress.track(new Promise<void>((resolve) => {
      finishUpload = resolve;
    }));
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
    const upload = UploadsInProgress.track(new Promise<void>((resolve) => {
      finishUpload = resolve;
    }));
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
    expect(JSON.parse(sessionStorage.getItem("ava:app-update-wait")!).tryCount).toBe(1);
  });



  it("retries after a stalled cleanup without duplicating it or reloading from stale attempts", async () => {
    let finishCleanup = () => {};
    unregisterMock.mockImplementation(() => {
      return new Promise((resolve) => {
        finishCleanup = () => resolve(true);
      });
    });
    AppUpdateWait.reportError(MAIN_TABLE_IS_MISSING);
    await vi.advanceTimersByTimeAsync(5 * SECOND_MS + 30 * MINUTE_MS);
    expect(AppUpdateWait.getStatus()).toBe("stopped");
    expect(fetchMock).toHaveBeenCalledTimes(30);
    expect(unregisterMock).toHaveBeenCalledTimes(1);
    AppUpdateWait.tryAgain();
    await vi.advanceTimersByTimeAsync(10 * SECOND_MS);
    expect(fetchMock).toHaveBeenCalledTimes(31);
    expect(unregisterMock).toHaveBeenCalledTimes(1);
    finishCleanup();
    await vi.advanceTimersByTimeAsync(0);
    expect(reloadMock).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(50 * SECOND_MS);
    expect(reloadMock).toHaveBeenCalledTimes(1);
    expect(unregisterMock).toHaveBeenCalledTimes(1);
  });

  it.each(["reachability", "cleanup"])(
    "asks on retry after an earlier cancelled unload during %s",
    async (stage) => {
      let finishStage = () => {};
      const pending = new Promise<void>((resolve) => {
        finishStage = resolve;
      });
      if (stage === "reachability") {
        fetchMock.mockImplementation(() => pending.then(() => ({ ok: true })));
      } else {
        unregisterMock.mockImplementation(() => pending.then(() => true));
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
