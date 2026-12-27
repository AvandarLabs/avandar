import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { forgetVirtualDatasetRecords } from "@/clients/datasets/source-datasets/forgetVirtualDatasetRecords/forgetVirtualDatasetRecords";

const { getIsOnline, readRecords } = vi.hoisted(() => {
  return {
    getIsOnline: vi.fn<() => boolean>(),
    readRecords: vi.fn<() => Promise<string>>(),
  };
});
vi.mock("@avandar/browser-utils", async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import("@avandar/browser-utils")>()),
    getIsOnline,
  };
});
vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", () => {
  return {
    VirtualDatasetClient: {
      getClientName: () => {
        return "VirtualDataset";
      },
    },
  };
});

const KEY = ["VirtualDataset", "getAll"];
const OTHER_KEY = ["VirtualDataset", "getOne"];

beforeEach(() => {
  readRecords.mockReset();
  getIsOnline.mockReturnValue(true);
});

describe("forgetVirtualDatasetRecords", () => {
  it("makes the next read ask again and keeps other cached data", async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(KEY, "earlier SQL");
    queryClient.setQueryData(["Dataset", "getAll"], []);
    await forgetVirtualDatasetRecords(queryClient);
    expect(queryClient.getQueryData(KEY)).toBeUndefined();
    expect(queryClient.getQueryData(["Dataset", "getAll"])).toEqual([]);
  });

  it("keeps the records while the browser is offline", async () => {
    getIsOnline.mockReturnValue(false);
    const queryClient = new QueryClient();
    queryClient.setQueryData(KEY, "earlier SQL");
    await forgetVirtualDatasetRecords(queryClient);
    expect(queryClient.getQueryData(KEY)).toBe("earlier SQL");
  });

  it("lets a running read finish, then forgets what it read", async () => {
    const queryClient = new QueryClient();
    const { promise, resolve } = Promise.withResolvers<string>();
    readRecords.mockReturnValue(promise);
    const read = queryClient.ensureQueryData({
      queryKey: KEY,
      queryFn: readRecords,
    });
    const forgotten = forgetVirtualDatasetRecords(queryClient);
    resolve("earlier SQL");
    await expect(read).resolves.toBe("earlier SQL");
    await forgotten;
    expect(queryClient.getQueryData(KEY)).toBeUndefined();
  });

  it("does not fail when a running read does", async () => {
    const queryClient = new QueryClient();
    readRecords.mockRejectedValue(new Error("offline"));
    const read = queryClient.fetchQuery({
      queryKey: KEY,
      queryFn: readRecords,
    });
    const forgotten = forgetVirtualDatasetRecords(queryClient);
    await expect(read).rejects.toThrow("offline");
    await expect(forgotten).resolves.toBeUndefined();
  });

  it("leaves a read alone that starts while it waits", async () => {
    const queryClient = new QueryClient();
    const first = Promise.withResolvers<string>();
    const later = Promise.withResolvers<string>();
    readRecords
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(later.promise);
    void queryClient.ensureQueryData({ queryKey: KEY, queryFn: readRecords });
    const forgotten = forgetVirtualDatasetRecords(queryClient);
    const laterRead = queryClient.ensureQueryData({
      queryKey: OTHER_KEY,
      queryFn: readRecords,
    });
    first.resolve("earlier SQL");
    await forgotten;
    later.resolve("current SQL");
    await expect(laterRead).resolves.toBe("current SQL");
  });
  it("keeps cached records when connectivity is lost during a read", async () => {
    const queryClient = new QueryClient();
    const pending = Promise.withResolvers<string>();
    readRecords.mockReturnValue(pending.promise);
    const read = queryClient.fetchQuery({
      queryKey: KEY,
      queryFn: readRecords,
    });
    const forgotten = forgetVirtualDatasetRecords(queryClient);
    getIsOnline.mockReturnValue(false);
    pending.resolve("SQL");
    await read;
    await forgotten;
    expect(queryClient.getQueryData(KEY)).toBe("SQL");
  });

  it("keeps a read that pauses while waiting", async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(KEY, "SQL");
    const pending = Promise.withResolvers<string>();
    readRecords.mockReturnValue(pending.promise);
    const read = queryClient.fetchQuery({
      queryKey: KEY,
      queryFn: readRecords,
    });
    const forgotten = forgetVirtualDatasetRecords(queryClient);
    queryClient.getQueryCache().find({ queryKey: KEY })?.setState({
      fetchStatus: "paused",
    });
    await expect(
      Promise.race([
        forgotten.then(() => {
          return "done";
        }),
        new Promise<string>((resolve) => {
          return setTimeout(() => {
            return resolve("timeout");
          }, 50);
        }),
      ]),
    ).resolves.toBe("done");
    expect(queryClient.getQueryData(KEY)).toBe("SQL");
    pending.resolve("SQL");
    await read;
  });
});
