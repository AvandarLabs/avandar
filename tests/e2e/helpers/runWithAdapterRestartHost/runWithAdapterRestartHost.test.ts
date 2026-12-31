/** Unit tests for cleanup and host disposal during adapter restart tests. */
import { describe, expect, it, vi } from "vitest";
import { runWithAdapterRestartHost } from "./runWithAdapterRestartHost";
import type { SyncHostStatusResponse } from "../syncTestHost/syncTestHost.types";

describe("runWithAdapterRestartHost", () => {
  it("runs cleanup before disposing the host once when the initial pull rejects", async () => {
    const events: string[] = [];
    const pullError = new Error("initial pull failed");
    const host = {
      pull: async () => {
        events.push("pull");
        throw pullError;
      },
      dispose: async () => {
        events.push("dispose");
      },
    };

    await expect(
      runWithAdapterRestartHost({
        startHost: async () => {
          events.push("start");
          return host;
        },
        run: async () => {
          events.push("run");
        },
        cleanup: async () => {
          events.push("cleanup");
        },
      }),
    ).rejects.toBe(pullError);

    expect(events).toEqual(["start", "pull", "cleanup", "dispose"]);
  });

  it("still disposes the host once when cleanup rejects after a failed pull", async () => {
    const cleanupError = new Error("cleanup failed");
    const host = {
      pull: async () => {
        throw new Error("initial pull failed");
      },
      dispose: vi.fn(async () => {}),
    };

    await expect(
      runWithAdapterRestartHost({
        startHost: async () => {
          return host;
        },
        run: vi.fn(async () => {}),
        cleanup: async () => {
          throw cleanupError;
        },
      }),
    ).rejects.toBe(cleanupError);

    expect(host.dispose).toHaveBeenCalledTimes(1);
  });

  it("runs cleanup without calling dispose when starting the host fails", async () => {
    const startError = new Error("spawn failed");
    const run = vi.fn(async () => {});
    const cleanup = vi.fn(async () => {});

    await expect(
      runWithAdapterRestartHost({
        startHost: async () => {
          throw startError;
        },
        run,
        cleanup,
      }),
    ).rejects.toBe(startError);

    expect(run).not.toHaveBeenCalled();
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it("passes the pulled host to run and disposes it once on success", async () => {
    const events: string[] = [];
    const host = {
      pull: async (): Promise<SyncHostStatusResponse> => {
        events.push("pull");
        return {
          connected: true,
          status: {
            waitingCount: 0,
            sendingCount: 0,
            acceptedCount: 0,
            refusedCount: 0,
            blockedCount: 0,
            changeSeq: 0,
            lastPullComplete: true,
          },
          pendingOutcomes: [],
        };
      },
      dispose: async () => {
        events.push("dispose");
      },
    };

    const result = await runWithAdapterRestartHost({
      startHost: async () => {
        return host;
      },
      run: async (activeHost) => {
        events.push("run");
        expect(activeHost).toBe(host);
        return "done";
      },
      cleanup: async () => {
        events.push("cleanup");
      },
    });

    expect(result).toBe("done");
    expect(events).toEqual(["pull", "run", "cleanup", "dispose"]);
  });

  it("preserves the pull error when host disposal rejects", async () => {
    const pullError = new Error("initial pull failed");
    const host = {
      pull: async () => {
        throw pullError;
      },
      dispose: vi.fn(async () => {
        throw new Error("disposal failed");
      }),
    };

    await expect(
      runWithAdapterRestartHost({
        startHost: async () => {
          return host;
        },
        run: vi.fn(async () => {}),
      }),
    ).rejects.toBe(pullError);

    expect(host.dispose).toHaveBeenCalledTimes(1);
  });
});
