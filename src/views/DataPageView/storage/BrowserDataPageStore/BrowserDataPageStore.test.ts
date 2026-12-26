// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createBrowserDataPageStore } from "@/views/DataPageView/storage/BrowserDataPageStore/BrowserDataPageStore";

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const PAGE = {
  ...DataPageDocument.makeEmpty(),
  header: { title: "County report" },
};

describe("createBrowserDataPageStore", () => {
  it("opens an empty page before anything was stored", async () => {
    const page = await createBrowserDataPageStore({ key: "a" }).load();

    expect(page).toMatchObject({ status: "ready", revision: 0 });
  });

  it("gives back what it stored, one revision later", async () => {
    const store = createBrowserDataPageStore({ key: "a" });

    expect(await store.save(PAGE, 0)).toEqual({ status: "saved", revision: 1 });
    expect(await store.load()).toEqual({
      status: "ready",
      document: PAGE,
      revision: 1,
    });
  });

  it("refuses a page that is older than the stored one", async () => {
    const store = createBrowserDataPageStore({ key: "a" });
    await store.save(PAGE, 0);

    expect(await store.save(DataPageDocument.makeEmpty(), 0)).toEqual({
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

    expect(await store.save(PAGE, 0)).toEqual({ status: "failed" });
  });
});
