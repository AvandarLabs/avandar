import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createDataPageSaver } from "@/views/DataPageView/storage/useDataPageSaving/createDataPageSaver/createDataPageSaver";
import type {
  DataPageStore,
  SaveDataPageResult,
} from "@/views/DataPageView/storage/DataPageStore.types";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

/** A saver whose store answers with `results`, one for each save. */
function _setUp(results: SaveDataPageResult[]) {
  const save = vi.fn<DataPageStore["save"]>(async () => {
    return results.shift() ?? { status: "failed" };
  });
  const document = {
    ...DataPageDocument.makeEmpty(),
    header: { title: "Cases" },
  };
  const saver = createDataPageSaver({
    store: { save, load: vi.fn() },
    revision: 4,
    getDocument: () => {
      return document;
    },
  });
  return { save, saver, document };
}

describe("createDataPageSaver", () => {
  it("waits for the latest edit deadline after a pending save", async () => {
    const { save, saver } = _setUp([]);
    let finish: (result: SaveDataPageResult) => void = () => {};
    save.mockImplementationOnce(() => {
      return new Promise((resolve) => {
        finish = resolve;
      });
    });
    save.mockResolvedValueOnce({ status: "saved", revision: 6 });
    saver.markChanged();
    await vi.advanceTimersByTimeAsync(1000);
    saver.markChanged();
    await vi.advanceTimersByTimeAsync(1000);
    saver.markChanged();
    finish({ status: "saved", revision: 5 });
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("retries after document extraction throws", async () => {
    const save = vi
      .fn<DataPageStore["save"]>()
      .mockResolvedValue({ status: "saved", revision: 1 });
    const getDocument = vi
      .fn()
      .mockImplementationOnce(() => {
        throw new Error("extract");
      })
      .mockReturnValue(DataPageDocument.makeEmpty());
    const saver = createDataPageSaver({
      store: { save, load: vi.fn() },
      revision: 0,
      getDocument,
    });
    saver.markChanged();
    await expect(saver.saveNow()).resolves.toEqual({ status: "failed" });
    await vi.advanceTimersByTimeAsync(5000);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("stops retries after disposal and resumes them when reactivated", async () => {
    const { save, saver } = _setUp([
      { status: "failed" },
      { status: "failed" },
      { status: "saved", revision: 5 },
    ]);
    saver.markChanged();
    saver.dispose();
    await saver.saveNow();
    await vi.advanceTimersByTimeAsync(10000);
    expect(save).toHaveBeenCalledTimes(1);
    saver.resume();
    await vi.advanceTimersByTimeAsync(10000);
    expect(save).toHaveBeenCalledTimes(3);
    expect(saver.getSnapshot().status).toBe("saved");
  });

  it("saves once, a second after the last change", async () => {
    const { save, saver, document } = _setUp([
      { status: "saved", revision: 5 },
    ]);
    saver.markChanged();
    await vi.advanceTimersByTimeAsync(900);
    saver.markChanged();
    await vi.advanceTimersByTimeAsync(900);
    expect(save).not.toHaveBeenCalled();
    expect(saver.getSnapshot().status).toBe("saving");

    await vi.advanceTimersByTimeAsync(100);
    expect(save.mock.calls).toEqual([[document, 4]]);
    expect(saver.getSnapshot()).toEqual({ status: "saved", revision: 5 });
  });

  it("saves a change made during a save after it, never at the same time", async () => {
    const { save, saver } = _setUp([]);
    let finish: (result: SaveDataPageResult) => void = () => {};
    save.mockImplementationOnce(() => {
      return new Promise((resolve) => {
        finish = resolve;
      });
    });
    save.mockResolvedValueOnce({ status: "saved", revision: 6 });
    saver.markChanged();
    await vi.advanceTimersByTimeAsync(1000);
    saver.markChanged();
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledTimes(1);

    finish({ status: "saved", revision: 5 });
    await vi.advanceTimersByTimeAsync(0);
    expect(save.mock.calls[1]?.[1]).toBe(5);
    expect(saver.getSnapshot()).toEqual({ status: "saved", revision: 6 });
  });

  it("tries again after a failure, and says so meanwhile", async () => {
    const { save, saver } = _setUp([
      { status: "failed" },
      { status: "saved", revision: 5 },
    ]);
    saver.markChanged();
    await vi.advanceTimersByTimeAsync(1000);
    expect(saver.getSnapshot().status).toBe("unsaved");

    await vi.advanceTimersByTimeAsync(5000);
    expect(save).toHaveBeenCalledTimes(2);
    expect(saver.getSnapshot().status).toBe("saved");
  });

  it("treats a store that throws as a failure", async () => {
    const { save, saver } = _setUp([]);
    save.mockRejectedValueOnce(new Error("offline"));
    saver.markChanged();

    await expect(saver.saveNow()).resolves.toEqual({ status: "failed" });
  });

  it("never saves again once someone else stored a newer version", async () => {
    const { save, saver } = _setUp([{ status: "stale" }]);
    saver.markChanged();
    await vi.advanceTimersByTimeAsync(1000);
    saver.markChanged();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(save).toHaveBeenCalledTimes(1);
    expect(saver.getSnapshot().status).toBe("stale");
    await expect(saver.saveNow()).resolves.toEqual({ status: "stale" });
  });

  it("saves at once when asked, and not at all without changes", async () => {
    const { save, saver } = _setUp([{ status: "saved", revision: 5 }]);
    await expect(saver.saveNow()).resolves.toEqual({
      status: "saved",
      revision: 4,
    });
    expect(save).not.toHaveBeenCalled();

    saver.markChanged();
    await expect(saver.saveNow()).resolves.toEqual({
      status: "saved",
      revision: 5,
    });
  });

  it("refuses to store a page that would not read back", async () => {
    const { save, saver, document } = _setUp([]);
    document.blocks = [];
    saver.markChanged();

    await expect(saver.saveNow()).resolves.toEqual({ status: "failed" });
    expect(save).not.toHaveBeenCalled();
  });
});
