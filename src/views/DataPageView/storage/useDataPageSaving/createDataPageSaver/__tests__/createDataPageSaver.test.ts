import { describe, expect, it, vi } from "vitest";
import {
  setUpSavingTest,
  registerSavingTestTimers,
} from "./createDataPageSaverFixture";
import type { User } from "$/models/User/User";
import type { SaveDataPageResult } from "@/views/DataPageView/storage/DataPageStore.types";

describe("createDataPageSaver", () => {
  registerSavingTestTimers();
  it("keeps the conflicting author available after saving stops", async () => {
    const authorId = "account-a" as User.Id;
    const { saver } = setUpSavingTest([
      { status: "stale", updatedBy: authorId },
    ]);
    saver.markChanged();
    await saver.saveNow();
    expect(saver.getSnapshot()).toMatchObject({
      status: "stale",
      conflictingAuthorId: authorId,
    });
    await expect(saver.saveNow()).resolves.toEqual({
      status: "stale",
      updatedBy: authorId,
    });
  });

  it("backs off failed saves at two, five, fifteen and then thirty seconds", async () => {
    const { save, saver } = setUpSavingTest([]);
    saver.markChanged();
    await saver.saveNow();
    const expectRetryAfter = async ({
      delay,
      calls,
    }: {
      delay: number;
      calls: number;
    }) => {
      await vi.advanceTimersByTimeAsync(delay - 1);
      expect(save).toHaveBeenCalledTimes(calls - 1);
      await vi.advanceTimersByTimeAsync(1);
      expect(save).toHaveBeenCalledTimes(calls);
    };
    await expectRetryAfter({ delay: 2000, calls: 2 });
    await expectRetryAfter({ delay: 5000, calls: 3 });
    await expectRetryAfter({ delay: 15_000, calls: 4 });
    await expectRetryAfter({ delay: 30_000, calls: 5 });
    await expectRetryAfter({ delay: 30_000, calls: 6 });
  });

  it("tries a new edit after one second and resets backoff after a successful save", async () => {
    const { save, saver } = setUpSavingTest([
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
    const { save, saver, document } = setUpSavingTest([
      { status: "saved", revision: 5 },
    ]);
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
    expect(save).toHaveBeenLastCalledWith(document, 4, "article");
    expect(saver.getSnapshot()).toEqual({ status: "saved", revision: 5 });
  });

  it("saves an overdue edit as soon as the older write fails", async () => {
    const { save, saver } = setUpSavingTest([{ status: "saved", revision: 5 }]);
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
    const { save, saver } = setUpSavingTest([]);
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
    const { save, saver } = setUpSavingTest([{ status: "saved", revision: 5 }]);
    const first = Promise.withResolvers<SaveDataPageResult>();
    save.mockReturnValueOnce(first.promise);
    saver.markChanged();
    const pending = Promise.all([saver.saveNow(), saver.saveNow()]);
    first.resolve({ status: "failed" });
    await expect(pending).resolves.toEqual([
      { status: "failed" },
      { status: "failed" },
    ]);
    expect(saver.getSnapshot()).toEqual({ status: "unsaved", revision: 4 });
    await vi.advanceTimersByTimeAsync(1999);
    expect(save).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(save).toHaveBeenCalledTimes(2);
    expect(saver.getSnapshot()).toEqual({ status: "saved", revision: 5 });
  });

  it("holds automatic saves until every hold is released once", async () => {
    const { save, saver } = setUpSavingTest([{ status: "saved", revision: 5 }]);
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
    const { save, saver } = setUpSavingTest([{ status: "saved", revision: 5 }]);
    const release = saver.holdSaves();
    saver.markChanged();
    await expect(saver.saveNow()).resolves.toEqual({
      status: "saved",
      revision: 5,
    });
    release();
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("rechecks holds after a timer has waited for a pending save", async () => {
    const { save, saver } = setUpSavingTest([]);
    const pending = Promise.withResolvers<SaveDataPageResult>();
    save
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce({ status: "saved", revision: 6 });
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
    const { save, saver } = setUpSavingTest([]);
    const release = saver.holdSaves();
    saver.markChanged();
    saver.dispose();
    await saver.saveNow();
    release();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("saves once, a second after the last change", async () => {
    const { save, saver, document } = setUpSavingTest([
      { status: "saved", revision: 5 },
    ]);
    saver.markChanged();
    await vi.advanceTimersByTimeAsync(900);
    saver.markChanged();
    await vi.advanceTimersByTimeAsync(900);
    expect(save).not.toHaveBeenCalled();
    expect(saver.getSnapshot().status).toBe("saving");

    await vi.advanceTimersByTimeAsync(100);
    expect(save.mock.calls).toEqual([[document, 4, "article"]]);
    expect(saver.getSnapshot()).toEqual({ status: "saved", revision: 5 });
  });

  it("saves a change made during a save after it, never at the same time", async () => {
    const { save, saver } = setUpSavingTest([]);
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
    const { save, saver } = setUpSavingTest([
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
    const { save, saver } = setUpSavingTest([]);
    save.mockRejectedValueOnce(new Error("offline"));
    saver.markChanged();

    await expect(saver.saveNow()).resolves.toEqual({ status: "failed" });
  });

  it("never saves again once someone else stored a newer version", async () => {
    const { save, saver } = setUpSavingTest([{ status: "stale" }]);
    saver.markChanged();
    await vi.advanceTimersByTimeAsync(1000);
    saver.markChanged();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(save).toHaveBeenCalledTimes(1);
    expect(saver.getSnapshot().status).toBe("stale");
    await expect(saver.saveNow()).resolves.toEqual({ status: "stale" });
  });

  it("saves at once when asked, and not at all without changes", async () => {
    const { save, saver } = setUpSavingTest([{ status: "saved", revision: 5 }]);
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
    const { save, saver, document } = setUpSavingTest([]);
    document.blocks = [];
    saver.markChanged();

    await expect(saver.saveNow()).resolves.toEqual({ status: "failed" });
    expect(save).not.toHaveBeenCalled();
  });
});
