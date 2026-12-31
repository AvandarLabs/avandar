import { noop } from "@avandar/utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LocalDeviceFixture } from "@/clients/localRecords/__tests__/LocalDeviceFixture";
import { createLocalRecordCache } from "@/clients/localRecords/createLocalRecordCache";
import type { LocalDevice } from "@/clients/localRecords/__tests__/LocalDeviceFixture";
import type { LocalRecordCache } from "@/clients/localRecords/createLocalRecordCache";

const SCOPE = { project: "project-1", person: "ana", workspace: "workspace-1" };
const KEY = "ChatThread/chat-1";

/** Lets everything run that does not wait for the device. */
async function _flushAsyncTasks(): Promise<void> {
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

describe("createLocalRecordCache", () => {
  let device: LocalDevice;

  const openCache = ({
    onStatusChange = noop,
    onIdle = noop,
  }: {
    onStatusChange?: () => void;
    onIdle?: () => void;
  } = {}): LocalRecordCache => {
    return createLocalRecordCache({
      store: device.openStore({ person: SCOPE.person }),
      scope: SCOPE,
      prefixes: ["ChatThread/", "ChatSessionIndex/"],
      onStatusChange,
      onIdle,
    });
  };
  const readAfterRestart = async (key: string): Promise<unknown> => {
    const cache = openCache();
    await cache.load();
    return cache.read(key);
  };

  beforeEach(() => {
    device = LocalDeviceFixture.create({
      project: SCOPE.project,
      workspaces: [SCOPE.workspace],
    });
  });

  it("is loading until every kind of record has been read", async () => {
    await openCache().write(KEY, { text: "stored" });
    const letGo = device.hold("lists");
    const statuses: string[] = [];
    const cache = openCache({
      onStatusChange: () => {
        statuses.push(cache.getStatus());
      },
    });
    const load = cache.load();
    expect(cache.getStatus()).toBe("loading");
    letGo();
    await load;

    expect(statuses).toEqual(["ready"]);
    expect(cache.read(KEY)).toEqual({ text: "stored" });
  });

  it("returns the same object until the record changes", async () => {
    await openCache().write(KEY, { text: "stored" });
    const cache = openCache();
    await cache.load();
    const first = cache.read(KEY);
    await cache.write("ChatThread/chat-2", { text: "other" });
    expect(cache.read(KEY)).toBe(first);

    const write = cache.write(KEY, { text: "changed" });
    const changed = cache.read(KEY);
    await write;
    expect(changed).toEqual({ text: "changed" });
    expect(cache.read(KEY)).toBe(changed);
  });

  it("keeps a change made while the records were still loading", async () => {
    await openCache().write(KEY, { text: "stored" });
    const letGo = device.hold("lists");
    const cache = openCache();
    const load = cache.load();
    const write = cache.write(KEY, { text: "newer" });
    letGo();
    await Promise.all([load, write]);

    expect(cache.read(KEY)).toEqual({ text: "newer" });
    expect(await readAfterRestart(KEY)).toEqual({ text: "newer" });
  });

  it("stores the last of several changes to a slow store", async () => {
    const cache = openCache();
    await cache.load();
    const letGo = device.hold("writes");
    const writes = ["one", "two", "three"].map((text) => {
      return cache.write(KEY, { text });
    });
    letGo();
    await Promise.all(writes);

    expect(await readAfterRestart(KEY)).toEqual({ text: "three" });
  });

  it("reports a failed write and keeps its text readable", async () => {
    const cache = openCache();
    await cache.load();
    await cache.write(KEY, { text: "stored" });
    const stopFailing = device.fail({ calls: "writes", prefix: KEY });

    expect(await cache.write(KEY, { text: "unsaved" })).toBe(false);
    expect(cache.read(KEY)).toEqual({ text: "unsaved" });
    expect(await readAfterRestart(KEY)).toEqual({ text: "stored" });

    stopFailing();
    expect(await cache.write(KEY, { text: "unsaved and more" })).toBe(true);
    expect(await readAfterRestart(KEY)).toEqual({ text: "unsaved and more" });
  });

  it("can be loaded again after the store could not be read", async () => {
    await openCache().write(KEY, { text: "stored" });
    const stopFailing = device.fail({ calls: "lists", prefix: "ChatThread/" });
    const cache = openCache();
    await expect(cache.load()).rejects.toThrow("The disk is full.");
    expect(cache.getStatus()).toBe("failed");

    stopFailing();
    await cache.load();
    expect(cache.getStatus()).toBe("ready");
    expect(cache.read(KEY)).toEqual({ text: "stored" });
  });

  it("changes the stored value of a record that is not loaded", async () => {
    await openCache().write(KEY, { count: 1 });
    const cache = openCache();
    const addOne = (current: unknown) => {
      return { count: (current as { count: number }).count + 1 };
    };
    await Promise.all([cache.update(KEY, addOne), cache.update(KEY, addOne)]);

    expect(await readAfterRestart(KEY)).toEqual({ count: 3 });
  });

  it.each([
    { order: "before the records load", isUpdateFirst: true },
    { order: "while the records load", isUpdateFirst: false },
  ])(
    "is loading until a change made $order is stored, so the next change adds to it",
    async ({ isUpdateFirst }) => {
      await openCache().write(KEY, { count: 1 });
      const cache = openCache();
      const addOne = (current: unknown) => {
        return { count: (current as { count: number }).count + 1 };
      };
      const letListsGo = device.hold("lists");
      const letWritesGo = device.hold("writes");
      const firstUpdate = isUpdateFirst ? cache.update(KEY, addOne) : undefined;
      const load = cache.load();
      const update = firstUpdate ?? cache.update(KEY, addOne);
      letListsGo();
      await _flushAsyncTasks();
      expect(cache.getStatus()).toBe("loading");

      letWritesGo();
      await Promise.all([load, update]);
      expect(cache.getStatus()).toBe("ready");
      expect(cache.read(KEY)).toEqual({ count: 2 });
      await cache.update(KEY, addOne);
      expect(await readAfterRestart(KEY)).toEqual({ count: 3 });
    },
  );

  it("removes a record that is not loaded only if the check accepts it", async () => {
    await openCache().write(KEY, { text: "newer" });
    const cache = openCache();
    const removeIfText = (text: string) => {
      return cache.remove(KEY, (current) => {
        return (current as { text: string }).text === text;
      });
    };
    await removeIfText("posted");
    expect(await readAfterRestart(KEY)).toEqual({ text: "newer" });

    await removeIfText("newer");
    expect(await readAfterRestart(KEY)).toBeUndefined();
  });

  it("is idle only once the last change has been stored", async () => {
    const onIdle = vi.fn();
    const cache = openCache({ onIdle });
    const letGo = device.hold("writes");
    const writes = [cache.write(KEY, { a: 1 }), cache.write(KEY, { a: 2 })];
    expect(cache.isIdle()).toBe(false);
    letGo();
    await Promise.all(writes);
    await vi.waitFor(() => {
      expect(onIdle).toHaveBeenCalledTimes(1);
    });
    expect(cache.isIdle()).toBe(true);
  });
});
