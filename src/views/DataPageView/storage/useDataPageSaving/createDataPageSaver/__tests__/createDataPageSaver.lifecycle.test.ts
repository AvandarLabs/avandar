import { describe, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createDataPageSaver } from "@/views/DataPageView/storage/useDataPageSaving/createDataPageSaver/createDataPageSaver";
import {
  setUpSavingTest,
  registerSavingTestTimers,
} from "./createDataPageSaverFixture";
import type {
  DataPageStore,
  SaveDataPageResult,
} from "@/views/DataPageView/storage/DataPageStore.types";

describe("createDataPageSaver", () => {
  registerSavingTestTimers();
  it("hands over the newest document once and cancels its scheduled save", async () => {
    const save = vi.fn<DataPageStore["save"]>();
    const saveWhileClosing = vi.fn(() => {
      return true;
    });
    let document = DataPageDocument.makeEmpty();
    const saver = createDataPageSaver({
      store: { save, saveWhileClosing, load: vi.fn() },
      revision: 4,
      getPage: () => {
        return { document, pageType: "article" };
      },
    });
    saver.markChanged();
    document = { ...document, header: { title: "Latest" } };
    expect(saver.canSaveWhileClosing()).toBe(true);
    expect(saver.saveWhileClosing()).toBe(true);
    expect(saver.saveWhileClosing()).toBe(false);
    expect(saveWhileClosing).toHaveBeenCalledExactlyOnceWith(
      document,
      4,
      "article",
    );
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).not.toHaveBeenCalled();
  });

  it("waits for an acknowledged revision on saveNow after a canceled unload", async () => {
    const save = vi
      .fn<DataPageStore["save"]>()
      .mockResolvedValue({ status: "saved", revision: 5 });
    const saveWhileClosing = vi.fn(() => {
      return true;
    });
    const document = DataPageDocument.makeEmpty();
    const saver = createDataPageSaver({
      store: { save, saveWhileClosing, load: vi.fn() },
      revision: 4,
      getPage: () => {
        return { document, pageType: "article" };
      },
    });
    saver.markChanged();
    expect(saver.saveWhileClosing("beforeunload")).toBe(true);
    expect(saveWhileClosing).toHaveBeenCalledExactlyOnceWith(
      document,
      4,
      "article",
    );
    await expect(saver.saveNow()).resolves.toEqual({
      status: "saved",
      revision: 5,
    });
    expect(save).toHaveBeenCalledExactlyOnceWith(document, 4, "article");
    expect(saver.getSnapshot()).toEqual({ status: "saved", revision: 5 });
  });

  it("refuses to hand over a newer edit until the first handoff is reconciled", async () => {
    const save = vi
      .fn<DataPageStore["save"]>()
      .mockResolvedValue({ status: "saved", revision: 6 });
    const saveWhileClosing = vi.fn(() => {
      return true;
    });
    let document = DataPageDocument.makeEmpty();
    const saver = createDataPageSaver({
      store: { save, saveWhileClosing, load: vi.fn() },
      revision: 4,
      getPage: () => {
        return { document, pageType: "article" };
      },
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
    await expect(saver.saveNow()).resolves.toEqual({
      status: "saved",
      revision: 6,
    });
    expect(save).toHaveBeenCalledExactlyOnceWith(document, 4, "article");

    document = { ...document, header: { title: "One more edit" } };
    saver.markChanged();
    expect(saver.canSaveWhileClosing()).toBe(true);
    expect(saver.saveWhileClosing("beforeunload")).toBe(true);
    expect(saver.saveWhileClosing()).toBe(true);
    expect(saveWhileClosing).toHaveBeenCalledTimes(2);
    expect(saveWhileClosing).toHaveBeenLastCalledWith(document, 6, "article");
  });

  it.each(["failed", "running", "unreadable", "unstorable", "rejected"])(
    "refuses a closing handoff when the page is %s",
    async (condition) => {
      const pending = Promise.withResolvers<SaveDataPageResult>();
      const save = vi
        .fn<DataPageStore["save"]>()
        .mockResolvedValue({ status: "failed" });
      const saveWhileClosing = vi.fn(() => {
        return condition !== "rejected";
      });
      const saver = createDataPageSaver({
        store: { save, saveWhileClosing, load: vi.fn() },
        revision: 4,
        getPage: () => {
          if (condition === "unreadable") {
            throw new Error("Editor unavailable");
          }
          const document = DataPageDocument.makeEmpty();
          return {
            document:
              condition === "unstorable"
                ? { ...document, blocks: [] }
                : document,
            pageType: "article",
          };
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
      expect(saveWhileClosing).toHaveBeenCalledTimes(
        condition === "rejected" ? 1 : 0,
      );
      pending.resolve({ status: "saved", revision: 5 });
      saver.dispose();
    },
  );

  it("waits for the latest edit deadline after a pending save", async () => {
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
    const getPage = vi
      .fn()
      .mockImplementationOnce(() => {
        throw new Error("extract");
      })
      .mockReturnValue({
        document: DataPageDocument.makeEmpty(),
        pageType: "article",
      });
    const saver = createDataPageSaver({
      store: { save, load: vi.fn() },
      revision: 0,
      getPage,
    });
    saver.markChanged();
    await expect(saver.saveNow()).resolves.toEqual({ status: "failed" });
    await vi.advanceTimersByTimeAsync(5000);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("leaves a failed teardown read unsaved until the live editor resumes", async () => {
    const first = Promise.withResolvers<SaveDataPageResult>();
    const save = vi
      .fn<DataPageStore["save"]>()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce({ status: "saved", revision: 6 });
    let document: DataPageDocument.T | undefined = DataPageDocument.makeEmpty();
    const saver = createDataPageSaver({
      store: { save, load: vi.fn() },
      revision: 4,
      getPage: () => {
        if (!document) {
          throw new Error("Editor unavailable");
        }
        return { document, pageType: "article" };
      },
    });
    saver.markChanged();
    void saver.saveNow();
    saver.markChanged();
    document = undefined;
    saver.dispose();
    const leaving = saver.saveNow();
    document = {
      ...DataPageDocument.makeEmpty(),
      header: { title: "Detached" },
    };
    first.resolve({ status: "saved", revision: 5 });
    await expect(leaving).resolves.toEqual({ status: "failed" });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(save).toHaveBeenCalledTimes(1);
    expect(saver.getSnapshot()).toEqual({ status: "unsaved", revision: 5 });

    document = {
      ...DataPageDocument.makeEmpty(),
      header: { title: "Resumed" },
    };
    saver.resume();
    await vi.advanceTimersByTimeAsync(2000);
    expect(save).toHaveBeenLastCalledWith(document, 5, "article");
    expect(saver.getSnapshot()).toEqual({ status: "saved", revision: 6 });
  });

  it("saves the live edit if the editor resumes before the older save finishes", async () => {
    const first = Promise.withResolvers<SaveDataPageResult>();
    const save = vi
      .fn<DataPageStore["save"]>()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce({ status: "saved", revision: 6 });
    let document = DataPageDocument.makeEmpty();
    const saver = createDataPageSaver({
      store: { save, load: vi.fn() },
      revision: 4,
      getPage: () => {
        return { document, pageType: "article" };
      },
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
    expect(save).toHaveBeenLastCalledWith(document, 5, "article");
  });

  it("stops retries after disposal and resumes them when reactivated", async () => {
    const { save, saver } = setUpSavingTest([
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
});
