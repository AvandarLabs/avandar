import { afterEach, describe, expect, it, vi } from "vitest";
import { clearSavedAppCopy } from "@/lib/offline/clearSavedAppCopy";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("clearSavedAppCopy", () => {
  it("waits for every unregister before clearing caches after a rejection", async () => {
    let finish = () => {};
    const pending = new Promise<boolean>((resolve) => {
      finish = () => {
        return resolve(true);
      };
    });
    const keys = vi.fn().mockResolvedValue([]);
    vi.stubGlobal("navigator", {
      serviceWorker: {
        getRegistrations: async () => {
          return [
            {
              unregister: () => {
                return Promise.reject(new Error("failed"));
              },
            },
            {
              unregister: () => {
                return pending;
              },
            },
          ];
        },
      },
    });
    vi.stubGlobal("window", { caches: {} });
    vi.stubGlobal("caches", { keys, delete: vi.fn() });

    const cleanup = clearSavedAppCopy();
    await new Promise((resolve) => {
      return setTimeout(resolve, 0);
    });
    expect(keys).not.toHaveBeenCalled();
    finish();
    await cleanup;
    expect(keys).toHaveBeenCalledOnce();
  });

  it("waits for every precache deletion after a rejection and preserves other caches", async () => {
    let finish = () => {};
    const pending = new Promise<boolean>((resolve) => {
      finish = () => {
        return resolve(true);
      };
    });
    const deleteCache = vi.fn((name: string) => {
      return name.endsWith("one")
        ? Promise.reject(new Error("failed"))
        : pending;
    });
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("window", { caches: {} });
    vi.stubGlobal("caches", {
      keys: async () => {
        return ["workbox-precache-one", "workbox-precache-two", "other"];
      },
      delete: deleteCache,
    });
    let completed = false;
    const cleanup = clearSavedAppCopy().then(() => {
      completed = true;
    });
    await new Promise((resolve) => {
      return setTimeout(resolve, 0);
    });
    expect(completed).toBe(false);
    expect(
      deleteCache.mock.calls.map(([name]) => {
        return name;
      }),
    ).toEqual(["workbox-precache-one", "workbox-precache-two"]);
    finish();
    await cleanup;
    expect(completed).toBe(true);
  });
  it("skips cache deletion when aborted while unregister is stalled", async () => {
    let finishUnregister = () => {};
    const keys = vi.fn().mockResolvedValue(["workbox-precache-one"]);
    const deleteCache = vi.fn().mockResolvedValue(true);
    vi.stubGlobal("navigator", {
      serviceWorker: {
        getRegistrations: async () => {
          return [
            {
              unregister: () => {
                return new Promise<boolean>((resolve) => {
                  finishUnregister = () => {
                    return resolve(true);
                  };
                });
              },
            },
          ];
        },
      },
    });
    vi.stubGlobal("window", { caches: {} });
    vi.stubGlobal("caches", { keys, delete: deleteCache });

    const controller = new AbortController();
    const cleanup = clearSavedAppCopy({ signal: controller.signal });
    await new Promise((resolve) => {
      return setTimeout(resolve, 0);
    });
    controller.abort();
    await cleanup;

    finishUnregister();
    await new Promise((resolve) => {
      return setTimeout(resolve, 0);
    });
    expect(keys).not.toHaveBeenCalled();
    expect(deleteCache).not.toHaveBeenCalled();
  });

  it("skips cache deletion when aborted while listing cache keys", async () => {
    let resolveKeys: (names: string[]) => void = () => {};
    let markKeysStarted: () => void = () => {};
    const keysStarted = new Promise<void>((resolve) => {
      markKeysStarted = resolve;
    });
    const keys = vi.fn(() => {
      markKeysStarted();
      return new Promise<string[]>((resolve) => {
        resolveKeys = resolve;
      });
    });
    const deleteCache = vi.fn().mockResolvedValue(true);
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("window", { caches: {} });
    vi.stubGlobal("caches", { keys, delete: deleteCache });

    const controller = new AbortController();
    const cleanup = clearSavedAppCopy({ signal: controller.signal });
    await keysStarted;
    expect(keys).toHaveBeenCalledTimes(1);

    controller.abort();
    await cleanup;

    resolveKeys(["workbox-precache-one"]);
    await new Promise((resolve) => {
      return setTimeout(resolve, 0);
    });
    expect(deleteCache).not.toHaveBeenCalled();
  });
});
