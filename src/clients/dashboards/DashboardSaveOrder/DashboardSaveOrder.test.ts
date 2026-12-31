/** Dashboard writes, editor supersession, and settled queue cleanup. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { DashboardSaveOrder } from "@/clients/dashboards/DashboardSaveOrder/DashboardSaveOrder";
import type { Dashboard } from "$/models/Dashboard/Dashboard";

function _deferred(): {
  promise: Promise<void>;
  resolve: () => void;
  reject: (error: Error) => void;
} {
  let resolve = (): void => {};
  let reject = (_error: Error): void => {};
  const promise = new Promise<void>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

let dashboardId: Dashboard.Id;

beforeEach(() => {
  dashboardId = uuid<Dashboard.Id>();
});

describe("DashboardSaveOrder", () => {
  it("sends only the newer editor save when an earlier preparation finishes later", async () => {
    const preparation = _deferred();
    const commits: string[] = [];
    DashboardSaveOrder.enqueueLatestSave({
      dashboardId,
      prepare: async () => {
        await preparation.promise;
        return "older";
      },
      commit: async (prepared) => {
        commits.push(prepared);
      },
    });
    DashboardSaveOrder.enqueueLatestSave({
      dashboardId,
      prepare: async () => {
        return "newer";
      },
      commit: async (prepared) => {
        commits.push(prepared);
      },
    });

    await DashboardSaveOrder.waitForSaves(dashboardId);
    expect(commits).toEqual(["newer"]);
    preparation.resolve();
    await preparation.promise;
    await Promise.resolve();
    expect(commits).toEqual(["newer"]);
  });

  it("runs queued appends in order after a pending editor save without coalescing", async () => {
    const pendingCommit = _deferred();
    const order: string[] = [];
    DashboardSaveOrder.enqueueLatestSave({
      dashboardId,
      prepare: async () => {
        return "A";
      },
      commit: async (prepared) => {
        order.push(prepared);
        await pendingCommit.promise;
      },
    });
    await vi.waitFor(() => {
      expect(order).toEqual(["A"]);
    });
    const appendOne = DashboardSaveOrder.enqueueWrite({
      dashboardId,
      write: async () => {
        order.push("B1");
      },
    });
    const appendTwo = DashboardSaveOrder.enqueueWrite({
      dashboardId,
      write: async () => {
        order.push("B2");
      },
    });
    await Promise.resolve();
    expect(order).toEqual(["A"]);

    pendingCommit.resolve();
    await Promise.all([appendOne, appendTwo]);
    expect(order).toEqual(["A", "B1", "B2"]);
  });

  it("waits for an editor preparation before running a subsequent append and avoids deadlock", async () => {
    const preparation = _deferred();
    const order: string[] = [];
    DashboardSaveOrder.enqueueLatestSave({
      dashboardId,
      prepare: async () => {
        await preparation.promise;
        return "A";
      },
      commit: async (prepared) => {
        order.push(prepared);
      },
    });
    const append = DashboardSaveOrder.enqueueWrite({
      dashboardId,
      write: async () => {
        order.push("B");
      },
    });
    await Promise.resolve();
    expect(order).toEqual([]);

    preparation.resolve();
    await append;
    expect(order).toEqual(["A", "B"]);
  });

  it("queues an editor save behind a pending append", async () => {
    const pendingAppend = _deferred();
    const append = DashboardSaveOrder.enqueueWrite({
      dashboardId,
      write: async () => {
        await pendingAppend.promise;
      },
    });
    const prepare = vi.fn(async () => {
      return "editor";
    });
    const commit = vi.fn(async () => {});
    DashboardSaveOrder.enqueueLatestSave({ dashboardId, prepare, commit });
    await Promise.resolve();
    expect(prepare).not.toHaveBeenCalled();

    pendingAppend.resolve();
    await append;
    await DashboardSaveOrder.waitForSaves(dashboardId);
    expect(prepare).toHaveBeenCalledOnce();
    expect(commit).toHaveBeenCalledOnce();
  });

  it("starts no wait timer after a dashboard's save has settled", async () => {
    DashboardSaveOrder.enqueueLatestSave({
      dashboardId,
      prepare: async () => {
        return "saved";
      },
      commit: async () => {},
    });
    await DashboardSaveOrder.waitForSaves(dashboardId);
    const setTimeout = vi.spyOn(globalThis, "setTimeout");
    try {
      await DashboardSaveOrder.waitForSaves(dashboardId);
      expect(setTimeout).not.toHaveBeenCalled();
    } finally {
      setTimeout.mockRestore();
    }
  });

  it("keeps waiting for a newer save when a superseded preparation settles", async () => {
    const preparation = _deferred();
    const pendingCommit = _deferred();
    DashboardSaveOrder.enqueueLatestSave({
      dashboardId,
      prepare: async () => {
        await preparation.promise;
        return "older";
      },
      commit: async () => {},
    });
    const commit = vi.fn(async () => {
      await pendingCommit.promise;
    });
    DashboardSaveOrder.enqueueLatestSave({
      dashboardId,
      prepare: async () => {
        return "newer";
      },
      commit,
    });
    await vi.waitFor(() => {
      expect(commit).toHaveBeenCalledOnce();
    });
    let hasOpened = false;
    const opening = DashboardSaveOrder.waitForSaves(dashboardId).then(() => {
      hasOpened = true;
    });
    preparation.resolve();
    await preparation.promise;
    await Promise.resolve();
    expect(hasOpened).toBe(false);

    pendingCommit.resolve();
    await opening;
    expect(hasOpened).toBe(true);
  });

  it("waits for a pending append and opens immediately for another dashboard", async () => {
    const pendingAppend = _deferred();
    const append = DashboardSaveOrder.enqueueWrite({
      dashboardId,
      write: async () => {
        await pendingAppend.promise;
      },
    });
    let hasOpened = false;
    const opening = DashboardSaveOrder.waitForSaves(dashboardId).then(() => {
      hasOpened = true;
    });
    await DashboardSaveOrder.waitForSaves(uuid<Dashboard.Id>());
    expect(hasOpened).toBe(false);

    pendingAppend.resolve();
    await Promise.all([append, opening]);
    expect(hasOpened).toBe(true);
  });

  it("releases a rejected preparation without blocking the next write", async () => {
    const commit = vi.fn(async () => {});
    DashboardSaveOrder.enqueueLatestSave({
      dashboardId,
      prepare: async () => {
        throw new Error("Preparation failed");
      },
      commit,
    });
    await DashboardSaveOrder.waitForSaves(dashboardId);
    const append = DashboardSaveOrder.enqueueWrite({
      dashboardId,
      write: async () => {
        return "saved";
      },
    });
    await expect(append).resolves.toBe("saved");
    expect(commit).not.toHaveBeenCalled();
  });

  it("returns a rejected write to its caller while releasing later writes", async () => {
    const pendingAppend = _deferred();
    const failedAppend = DashboardSaveOrder.enqueueWrite({
      dashboardId,
      write: async () => {
        await pendingAppend.promise;
      },
    });
    const rejection = expect(failedAppend).rejects.toThrow("Update failed");
    const nextAppend = DashboardSaveOrder.enqueueWrite({
      dashboardId,
      write: async () => {
        return "saved";
      },
    });
    pendingAppend.reject(new Error("Update failed"));
    await rejection;
    await expect(nextAppend).resolves.toBe("saved");
    await DashboardSaveOrder.waitForSaves(dashboardId);
    const setTimeout = vi.spyOn(globalThis, "setTimeout");
    try {
      await DashboardSaveOrder.waitForSaves(dashboardId);
      expect(setTimeout).not.toHaveBeenCalled();
    } finally {
      setTimeout.mockRestore();
    }
  });
});
