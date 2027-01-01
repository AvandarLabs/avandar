// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createBrowserDataPageStore } from "@/views/DataPageView/storage/createBrowserDataPageStore/createBrowserDataPageStore";
import { createDataPageSaver } from "@/views/DataPageView/storage/useDataPageSaving/createDataPageSaver/createDataPageSaver";

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const PAGE = {
  ...DataPageDocument.makeEmpty(),
  header: { title: "County report" },
};

describe("createBrowserDataPageStore", () => {
  it("preserves malformed stored bytes and refuses to load or overwrite them", async () => {
    localStorage.setItem("a", "broken");
    const store = createBrowserDataPageStore({ key: "a" });
    await expect(store.load()).rejects.toThrow();
    expect(await store.save(PAGE, 0, "blank")).toEqual({ status: "failed" });
    expect(localStorage.getItem("a")).toBe("broken");
  });

  it("reports a transient read error as failed and permits a retry", async () => {
    const getItem = vi
      .fn()
      .mockImplementationOnce(() => {
        throw new Error("unavailable");
      })
      .mockReturnValue(null);
    vi.stubGlobal("localStorage", { getItem, setItem: vi.fn() });
    const store = createBrowserDataPageStore({ key: "a" });
    expect(await store.save(PAGE, 0, "blank")).toEqual({ status: "failed" });
    expect(await store.save(PAGE, 0, "blank")).toEqual({
      status: "saved",
      revision: 1,
    });
  });

  it("refuses revision overflow without changing stored bytes", async () => {
    const bytes = JSON.stringify({
      revision: Number.MAX_SAFE_INTEGER,
      document: PAGE,
    });
    localStorage.setItem("a", bytes);
    const store = createBrowserDataPageStore({ key: "a" });
    expect(await store.save(PAGE, Number.MAX_SAFE_INTEGER, "blank")).toEqual({
      status: "failed",
    });
    expect(localStorage.getItem("a")).toBe(bytes);
  });

  it("opens an empty page before anything was stored", async () => {
    const page = await createBrowserDataPageStore({ key: "a" }).load();

    expect(page).toMatchObject({
      status: "ready",
      revision: 0,
      pageType: "blank",
    });
  });

  it("gives back what it stored, one revision later", async () => {
    const store = createBrowserDataPageStore({ key: "a" });

    expect(await store.save(PAGE, 0, "article")).toEqual({
      status: "saved",
      revision: 1,
    });
    expect(await store.load()).toEqual({
      status: "ready",
      document: PAGE,
      revision: 1,
      pageType: "article",
    });
  });

  it("loads a page stored without a type as blank", async () => {
    localStorage.setItem(
      "a",
      JSON.stringify({ revision: 3, document: DataPageDocument.toJson(PAGE) }),
    );
    const store = createBrowserDataPageStore({ key: "a" });
    await expect(store.load()).resolves.toEqual({
      status: "ready",
      document: PAGE,
      revision: 3,
      pageType: "blank",
    });
  });

  it("refuses a page that is older than the stored one", async () => {
    const store = createBrowserDataPageStore({ key: "a" });
    await store.save(PAGE, 0, "blank");

    expect(await store.save(DataPageDocument.makeEmpty(), 0, "blank")).toEqual({
      status: "stale",
    });
    expect(await store.load()).toMatchObject({ document: PAGE });
  });

  it("says so when the browser has no room", async () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        return null;
      },
      setItem: () => {
        throw new Error("Quota exceeded");
      },
    });
    const store = createBrowserDataPageStore({ key: "a" });

    expect(await store.save(PAGE, 0, "blank")).toEqual({ status: "failed" });
  });
});

it("stores the latest edit synchronously on pagehide after an earlier save", async () => {
  vi.stubGlobal("navigator", {
    locks: {
      request: vi.fn(() => {
        return new Promise(() => {});
      }),
    },
  });
  const store = createBrowserDataPageStore({ key: "a" });
  let document = PAGE;
  const saver = createDataPageSaver({
    store,
    revision: 0,
    getPage: () => {
      return { document, pageType: "blank" };
    },
  });
  saver.markChanged();
  const firstSave = saver.saveNow();
  expect(JSON.parse(localStorage.getItem("a")!)).toMatchObject({ revision: 1 });
  await firstSave;
  document = { ...PAGE, header: { title: "Latest" } };
  saver.markChanged();
  const save = () => {
    void saver.saveNow();
  };
  window.addEventListener("pagehide", save, { once: true });
  window.dispatchEvent(new Event("pagehide"));
  expect(JSON.parse(localStorage.getItem("a")!)).toMatchObject({
    revision: 2,
    document: { header: { title: "Latest" } },
  });
  expect(
    await createBrowserDataPageStore({ key: "a" }).save(PAGE, 0, "blank"),
  ).toEqual({
    status: "stale",
  });
  saver.dispose();
});
