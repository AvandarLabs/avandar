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
});
