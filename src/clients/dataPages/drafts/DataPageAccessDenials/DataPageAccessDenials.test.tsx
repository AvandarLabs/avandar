/** Account-bound denials survive module recreation without deleting content. */
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";

const PAGE_ACCOUNT = { accountId: "account-a" as User.Id, dataPageId: "page-a" as DataPage.Id };

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
});
afterEach(() => { vi.unstubAllGlobals(); });

it("retains a denial after recreation while other accounts and pages stay unaffected", async () => {
  const { DataPageAccessDenials } = await import("./DataPageAccessDenials");
  localStorage.setItem("authored-content", "My words");
  DataPageAccessDenials.record(PAGE_ACCOUNT);
  vi.resetModules();
  const { DataPageAccessDenials: recreated } = await import("./DataPageAccessDenials");
  expect(recreated.has(PAGE_ACCOUNT)).toBe(true);
  expect(recreated.has({ ...PAGE_ACCOUNT, accountId: "account-b" as User.Id })).toBe(false);
  expect(recreated.has({ ...PAGE_ACCOUNT, dataPageId: "page-b" as DataPage.Id })).toBe(false);
  recreated.clear(PAGE_ACCOUNT);
  expect(recreated.has(PAGE_ACCOUNT)).toBe(false);
  expect(localStorage.getItem("authored-content")).toBe("My words");
});

it("remembers the session's denial when persistent storage is full", async () => {
  const { DataPageAccessDenials } = await import("./DataPageAccessDenials");
  const storage = localStorage;
  vi.stubGlobal("localStorage", {
    getItem: storage.getItem.bind(storage),
    removeItem: storage.removeItem.bind(storage),
    setItem: () => { throw new Error("Quota exceeded"); },
  });
  DataPageAccessDenials.record(PAGE_ACCOUNT);
  expect(storage.length).toBe(0);
  expect(DataPageAccessDenials.has(PAGE_ACCOUNT)).toBe(true);
  DataPageAccessDenials.clear(PAGE_ACCOUNT);
  expect(DataPageAccessDenials.has(PAGE_ACCOUNT)).toBe(false);
});

it("refuses offline fallback when stored denials cannot be read", async () => {
  const { DataPageAccessDenials } = await import("./DataPageAccessDenials");
  vi.stubGlobal("localStorage", {
    getItem: () => { throw new Error("Storage unavailable"); },
  });
  expect(DataPageAccessDenials.has(PAGE_ACCOUNT)).toBe(true);
});
