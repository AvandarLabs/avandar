import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createDataPageSaver } from "@/views/DataPageView/storage/useDataPageSaving/createDataPageSaver/createDataPageSaver";
import type { User } from "$/models/User/User";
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
  it("keeps the conflicting author available after saving stops", async () => {
    const authorId = "account-a" as User.Id;
    const { saver } = _setUp([{ status: "stale", updatedBy: authorId }]);
    saver.markChanged();
    await saver.saveNow();
    expect(saver.getSnapshot()).toMatchObject({ status: "stale", conflictingAuthorId: authorId });
    await expect(saver.saveNow()).resolves.toEqual({ status: "stale", updatedBy: authorId });
  });

  it("backs off failed saves at two, five, fifteen and then thirty seconds", async () => {
    const { save, saver } = _setUp([]);
    saver.markChanged();
    await saver.saveNow();
    const expectRetryAfter = async (delay: number, calls: number) => {
      await vi.advanceTimersByTimeAsync(delay - 1);
      expect(save).toHaveBeenCalledTimes(calls - 1);
      await vi.advanceTimersByTimeAsync(1);
      expect(save).toHaveBeenCalledTimes(calls);
    };
    await expectRetryAfter(2000, 2);
    await expectRetryAfter(5000, 3);
    await expectRetryAfter(15_000, 4);
    await expectRetryAfter(30_000, 5);
    await expectRetryAfter(30_000, 6);
  });

  it("tries a new edit after one second and resets backoff after a successful save", async () => {
    const { save, saver } = _setUp([
      { status: "failed" },
      { status: "failed" },
      { status: "saved", revision: 5 },
      { status: "failed" },
      { status: "saved", revision: 6 },
    ]);
    saver.markChanged();
    await saver.saveNow();
    await vi.advanceTimersByTimeAsync(2000);
    saver.markChanged();
    await vi.advanceTimersByTimeAsync(999);
    expect(save).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(saver.getSnapshot()).toEqual({ status: "saved", revision: 5 });
    saver.markChanged();
    await saver.saveNow();
    await vi.advanceTimersByTimeAsync(1999);
    expect(save).toHaveBeenCalledTimes(4);
    await vi.advanceTimersByTimeAsync(1);
    expect(saver.getSnapshot()).toEqual({ status: "saved", revision: 6 });
  });

  it("keeps the newer edit's one-second deadline when the older save fails", async () => {
    const { save, saver, document } = _setUp([{ status: "saved", revision: 5 }]);
    const first = Promise.withResolvers<SaveDataPageResult>();
    save.mockReturnValueOnce(first.promise);
    saver.markChanged();
    const pending = saver.saveNow();
    saver.markChanged();
    await vi.advanceTimersByTimeAsync(400);
    first.resolve({ status: "failed" });
    await pending;

    await vi.advanceTimersByTimeAsync(599);
    expect(save).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith(document, 4);
    expect(saver.getSnapshot()).toEqual({ status: "saved", revision: 5 });
  });

  it("saves an overdue edit as soon as the older write fails", async () => {
    const { save, saver } = _setUp([{ status: "saved", revision: 5 }]);
    const first = Promise.withResolvers<SaveDataPageResult>();
    save.mockReturnValueOnce(first.promise);
    saver.markChanged();
    void saver.saveNow();
    saver.markChanged();
    await vi.advanceTimersByTimeAsync(1200);
    expect(save).toHaveBeenCalledTimes(1);
    first.resolve({ status: "failed" });
    await vi.advanceTimersByTimeAsync(0);
    expect(saver.getSnapshot()).toEqual({ status: "saved", revision: 5 });
    await vi.advanceTimersByTimeAsync(2000);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("coalesces saveNow callers while awaiting the newest revision", async () => {
    const { save, saver } = _setUp([]);
    const first = Promise.withResolvers<SaveDataPageResult>();
    const second = Promise.withResolvers<SaveDataPageResult>();
    save.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    saver.markChanged();
    await vi.advanceTimersByTimeAsync(1000);
    saver.markChanged();
    const pending = Promise.all([saver.saveNow(), saver.saveNow()]);
    first.resolve({ status: "saved", revision: 5 });
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1]?.[1]).toBe(5);
    second.resolve({ status: "saved", revision: 6 });
    await expect(pending).resolves.toEqual([
      { status: "saved", revision: 6 },
      { status: "saved", revision: 6 },
    ]);
  });

  it("shares a failed saveNow attempt and waits two seconds before retrying", async () => {
    const { save, saver } = _setUp([{ status: "saved", revision: 5 }]);
    const first = Promise.withResolvers<SaveDataPageResult>();
    save.mockReturnValueOnce(first.promise);
    saver.markChanged();
    const pending = Promise.all([saver.saveNow(), saver.saveNow()]);
    first.resolve({ status: "failed" });
    await expect(pending).resolves.toEqual([{ status: "failed" }, { status: "failed" }]);
    expect(saver.getSnapshot()).toEqual({ status: "unsaved", revision: 4 });
    await vi.advanceTimersByTimeAsync(1999);
    expect(save).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(save).toHaveBeenCalledTimes(2);
    expect(saver.getSnapshot()).toEqual({ status: "saved", revision: 5 });
  });

  it("holds automatic saves until every hold is released once", async () => {
    const { save, saver } = _setUp([{ status: "saved", revision: 5 }]);
    const release = saver.holdSaves();
    const releaseOther = saver.holdSaves();
    saver.markChanged();
    await vi.advanceTimersByTimeAsync(30_000);
    release();
    release();
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).not.toHaveBeenCalled();
    releaseOther();
    await vi.advanceTimersByTimeAsync(999);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("saveNow writes while automatic saves are held", async () => {
    const { save, saver } = _setUp([{ status: "saved", revision: 5 }]);
    const release = saver.holdSaves();
    saver.markChanged();
    await expect(saver.saveNow()).resolves.toEqual({ status: "saved", revision: 5 });
    release();
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("rechecks holds after a timer has waited for a pending save", async () => {
    const { save, saver } = _setUp([]);
    const pending = Promise.withResolvers<SaveDataPageResult>();
    save.mockReturnValueOnce(pending.promise).mockResolvedValueOnce({ status: "saved", revision: 6 });
    saver.markChanged();
    await vi.advanceTimersByTimeAsync(1000);
    saver.markChanged();
    await vi.advanceTimersByTimeAsync(1000);
    const release = saver.holdSaves();
    pending.resolve({ status: "saved", revision: 5 });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(save).toHaveBeenCalledTimes(1);
    release();
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("does not retry a disposed saver when its hold is released", async () => {
    const { save, saver } = _setUp([]);
    const release = saver.holdSaves();
    saver.markChanged();
    saver.dispose();
    await saver.saveNow();
    release();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("hands over the newest document once and cancels its scheduled save", async () => {
    const save = vi.fn<DataPageStore["save"]>();
    const saveWhileClosing = vi.fn(() => true);
    let document = DataPageDocument.makeEmpty();
    const saver = createDataPageSaver({
      store: { save, saveWhileClosing, load: vi.fn() },
      revision: 4,
      getDocument: () => document,
    });
    saver.markChanged();
    document = { ...document, header: { title: "Latest" } };
    expect(saver.canSaveWhileClosing()).toBe(true);
    expect(saver.saveWhileClosing()).toBe(true);
    expect(saver.saveWhileClosing()).toBe(false);
    expect(saveWhileClosing).toHaveBeenCalledExactlyOnceWith(document, 4);
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).not.toHaveBeenCalled();
  });

  it("waits for an acknowledged revision on saveNow after a canceled unload", async () => {
    const save = vi.fn<DataPageStore["save"]>().mockResolvedValue({ status: "saved", revision: 5 });
    const saveWhileClosing = vi.fn(() => true);
    const document = DataPageDocument.makeEmpty();
    const saver = createDataPageSaver({
      store: { save, saveWhileClosing, load: vi.fn() },
      revision: 4,
      getDocument: () => document,
    });
    saver.markChanged();
    expect(saver.saveWhileClosing("beforeunload")).toBe(true);
    expect(saveWhileClosing).toHaveBeenCalledExactlyOnceWith(document, 4);
    await expect(saver.saveNow()).resolves.toEqual({ status: "saved", revision: 5 });
    expect(save).toHaveBeenCalledExactlyOnceWith(document, 4);
    expect(saver.getSnapshot()).toEqual({ status: "saved", revision: 5 });
  });

  it("refuses to hand over a newer edit until the first handoff is reconciled", async () => {
    const save = vi.fn<DataPageStore["save"]>().mockResolvedValue({ status: "saved", revision: 6 });
    const saveWhileClosing = vi.fn(() => true);
    let document = DataPageDocument.makeEmpty();
    const saver = createDataPageSaver({
      store: { save, saveWhileClosing, load: vi.fn() },
      revision: 4,
      getDocument: () => document,
    });
    saver.markChanged();
    expect(saver.saveWhileClosing("beforeunload")).toBe(true);
    expect(saver.saveWhileClosing("beforeunload")).toBe(true);
    document = { ...document, header: { title: "Another edit" } };
    saver.markChanged();
    expect(saver.canSaveWhileClosing()).toBe(false);
    expect(saver.saveWhileClosing("beforeunload")).toBe(false);
    expect(saver.saveWhileClosing()).toBe(false);
    expect(saveWhileClosing).toHaveBeenCalledTimes(1);
    await expect(saver.saveNow()).resolves.toEqual({ status: "saved", revision: 6 });
    expect(save).toHaveBeenCalledExactlyOnceWith(document, 4);

    document = { ...document, header: { title: "One more edit" } };
    saver.markChanged();
    expect(saver.canSaveWhileClosing()).toBe(true);
    expect(saver.saveWhileClosing("beforeunload")).toBe(true);
    expect(saver.saveWhileClosing()).toBe(true);
    expect(saveWhileClosing).toHaveBeenCalledTimes(2);
    expect(saveWhileClosing).toHaveBeenLastCalledWith(document, 6);
  });

  it.each(["failed", "running", "unreadable", "unstorable", "rejected"])(
    "refuses a closing handoff when the page is %s",
    async (condition) => {
      const pending = Promise.withResolvers<SaveDataPageResult>();
      const save = vi.fn<DataPageStore["save"]>().mockResolvedValue({ status: "failed" });
      const saveWhileClosing = vi.fn(() => condition !== "rejected");
      const saver = createDataPageSaver({
        store: { save, saveWhileClosing, load: vi.fn() },
        revision: 4,
        getDocument: () => {
          if (condition === "unreadable") {
            throw new Error("Editor unavailable");
          }
          const document = DataPageDocument.makeEmpty();
          return condition === "unstorable" ? { ...document, blocks: [] } : document;
        },
      });
      saver.markChanged();
      if (condition === "failed") {
        await saver.saveNow();
      }
      if (condition === "running") {
        save.mockReturnValueOnce(pending.promise);
        void saver.saveNow();
      }
      expect(saver.saveWhileClosing()).toBe(false);
      expect(saveWhileClosing).toHaveBeenCalledTimes(condition === "rejected" ? 1 : 0);
      pending.resolve({ status: "saved", revision: 5 });
      saver.dispose();
    },
  );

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

  it("leaves a failed teardown read unsaved until the live editor resumes", async () => {
    const first = Promise.withResolvers<SaveDataPageResult>();
    const save = vi.fn<DataPageStore["save"]>()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce({ status: "saved", revision: 6 });
    let document: DataPageDocument.T | undefined = DataPageDocument.makeEmpty();
    const saver = createDataPageSaver({
      store: { save, load: vi.fn() },
      revision: 4,
      getDocument: () => {
        if (!document) {
          throw new Error("Editor unavailable");
        }
        return document;
      },
    });
    saver.markChanged();
    void saver.saveNow();
    saver.markChanged();
    document = undefined;
    saver.dispose();
    const leaving = saver.saveNow();
    document = { ...DataPageDocument.makeEmpty(), header: { title: "Detached" } };
    first.resolve({ status: "saved", revision: 5 });
    await expect(leaving).resolves.toEqual({ status: "failed" });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(save).toHaveBeenCalledTimes(1);
    expect(saver.getSnapshot()).toEqual({ status: "unsaved", revision: 5 });

    document = { ...DataPageDocument.makeEmpty(), header: { title: "Resumed" } };
    saver.resume();
    await vi.advanceTimersByTimeAsync(2000);
    expect(save).toHaveBeenLastCalledWith(document, 5);
    expect(saver.getSnapshot()).toEqual({ status: "saved", revision: 6 });
  });

  it("saves the live edit if the editor resumes before the older save finishes", async () => {
    const first = Promise.withResolvers<SaveDataPageResult>();
    const save = vi.fn<DataPageStore["save"]>()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce({ status: "saved", revision: 6 });
    let document = DataPageDocument.makeEmpty();
    const saver = createDataPageSaver({
      store: { save, load: vi.fn() },
      revision: 4,
      getDocument: () => document,
    });
    saver.markChanged();
    void saver.saveNow();
    document = { ...document, header: { title: "Leaving" } };
    saver.markChanged();
    saver.dispose();
    const leaving = saver.saveNow();
    saver.resume();
    document = { ...document, header: { title: "Resumed" } };
    saver.markChanged();
    first.resolve({ status: "saved", revision: 5 });
    await expect(leaving).resolves.toEqual({ status: "saved", revision: 6 });
    await vi.advanceTimersByTimeAsync(2000);
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith(document, 5);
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
