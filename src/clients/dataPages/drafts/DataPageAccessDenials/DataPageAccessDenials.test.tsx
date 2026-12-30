/** Account-bound denials survive module recreation without deleting content. */
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";

const PAGE_ACCOUNT = {
  accountId: "account-a" as User.Id,
  dataPageId: "page-a" as DataPage.Id,
};

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

it("retains a denial after recreation while other accounts and pages stay unaffected", async () => {
  const { DataPageAccessDenials } = await import("./DataPageAccessDenials");
  localStorage.setItem("authored-content", "My words");
  DataPageAccessDenials.record(PAGE_ACCOUNT);
  vi.resetModules();
  const { DataPageAccessDenials: recreated } =
    await import("./DataPageAccessDenials");
  expect(recreated.has(PAGE_ACCOUNT)).toBe(true);
  expect(
    recreated.has({ ...PAGE_ACCOUNT, accountId: "account-b" as User.Id }),
  ).toBe(false);
  expect(
    recreated.has({ ...PAGE_ACCOUNT, dataPageId: "page-b" as DataPage.Id }),
  ).toBe(false);
  recreated.acknowledge({
    ...PAGE_ACCOUNT,
    observed: recreated.capture(PAGE_ACCOUNT),
  });
  expect(recreated.has(PAGE_ACCOUNT)).toBe(false);
  expect(localStorage.getItem("authored-content")).toBe("My words");
});

it("remembers the session's denial when persistent storage is full", async () => {
  const { DataPageAccessDenials } = await import("./DataPageAccessDenials");
  const storage = localStorage;
  vi.stubGlobal("localStorage", {
    getItem: storage.getItem.bind(storage),
    removeItem: storage.removeItem.bind(storage),
    setItem: () => {
      throw new Error("Quota exceeded");
    },
  });
  DataPageAccessDenials.record(PAGE_ACCOUNT);
  expect(storage.length).toBe(0);
  expect(DataPageAccessDenials.has(PAGE_ACCOUNT)).toBe(true);
  DataPageAccessDenials.acknowledge({
    ...PAGE_ACCOUNT,
    observed: DataPageAccessDenials.capture(PAGE_ACCOUNT),
  });
  expect(DataPageAccessDenials.has(PAGE_ACCOUNT)).toBe(false);
});

it("refuses offline fallback when stored denials cannot be read", async () => {
  const { DataPageAccessDenials } = await import("./DataPageAccessDenials");
  vi.stubGlobal("localStorage", {
    getItem: () => {
      throw new Error("Storage unavailable");
    },
  });
  expect(DataPageAccessDenials.has(PAGE_ACCOUNT)).toBe(true);
});

it("honors a legacy denial until its token is acknowledged by live allowance", async () => {
  const { DataPageAccessDenials } = await import("./DataPageAccessDenials");
  localStorage.setItem("avandar:data-page-access-denied:account-a:page-a", "1");
  expect(DataPageAccessDenials.has(PAGE_ACCOUNT)).toBe(true);
  expect(
    DataPageAccessDenials.acknowledge({
      ...PAGE_ACCOUNT,
      observed: DataPageAccessDenials.capture(PAGE_ACCOUNT),
    }),
  ).toBe(true);
  expect(DataPageAccessDenials.has(PAGE_ACCOUNT)).toBe(false);
  DataPageAccessDenials.record(PAGE_ACCOUNT);
  expect(DataPageAccessDenials.has(PAGE_ACCOUNT)).toBe(true);
});

it("does not acknowledge a newer tab's denial with an older allowance", async () => {
  const { DataPageAccessDenials: firstTab } =
    await import("./DataPageAccessDenials");
  firstTab.record(PAGE_ACCOUNT);
  const observed = firstTab.capture(PAGE_ACCOUNT);
  vi.resetModules();
  const { DataPageAccessDenials: secondTab } =
    await import("./DataPageAccessDenials");
  secondTab.record(PAGE_ACCOUNT);
  expect(firstTab.acknowledge({ ...PAGE_ACCOUNT, observed })).toBe(false);
  expect(secondTab.has(PAGE_ACCOUNT)).toBe(true);
  const fresh = secondTab.capture(PAGE_ACCOUNT);
  expect(secondTab.acknowledge({ ...PAGE_ACCOUNT, observed: fresh })).toBe(
    true,
  );
  expect(secondTab.has(PAGE_ACCOUNT)).toBe(false);
  expect(firstTab.acknowledge({ ...PAGE_ACCOUNT, observed })).toBe(false);
  expect(secondTab.has(PAGE_ACCOUNT)).toBe(true);
  secondTab.acknowledge({ ...PAGE_ACCOUNT, observed: fresh });
  expect(secondTab.has(PAGE_ACCOUNT)).toBe(false);
  expect(localStorage.length).toBe(2);
});

it("preserves a cross-tab denial arriving during the acknowledgment write", async () => {
  const { DataPageAccessDenials: firstTab } =
    await import("./DataPageAccessDenials");
  firstTab.record(PAGE_ACCOUNT);
  const observed = firstTab.capture(PAGE_ACCOUNT);
  vi.resetModules();
  const { DataPageAccessDenials: secondTab } =
    await import("./DataPageAccessDenials");
  const storage = localStorage;
  vi.stubGlobal("localStorage", {
    getItem: storage.getItem.bind(storage),
    setItem: (key: string, value: string) => {
      if (key.endsWith(":allowed")) {
        secondTab.record(PAGE_ACCOUNT);
      }
      storage.setItem(key, value);
    },
  });
  expect(firstTab.acknowledge({ ...PAGE_ACCOUNT, observed })).toBe(false);
  expect(firstTab.has(PAGE_ACCOUNT)).toBe(true);
  expect(secondTab.has(PAGE_ACCOUNT)).toBe(true);
  expect(storage.length).toBe(2);
});

it("retains a newer memory-only denial when the old allowance completes", async () => {
  const { DataPageAccessDenials } = await import("./DataPageAccessDenials");
  const storage = localStorage;
  vi.stubGlobal("localStorage", {
    getItem: storage.getItem.bind(storage),
    setItem: () => {
      throw new Error("Quota exceeded");
    },
  });
  DataPageAccessDenials.record(PAGE_ACCOUNT);
  const observed = DataPageAccessDenials.capture(PAGE_ACCOUNT);
  DataPageAccessDenials.record(PAGE_ACCOUNT);
  expect(DataPageAccessDenials.acknowledge({ ...PAGE_ACCOUNT, observed })).toBe(
    false,
  );
  expect(DataPageAccessDenials.has(PAGE_ACCOUNT)).toBe(true);
  expect(
    DataPageAccessDenials.acknowledge({
      ...PAGE_ACCOUNT,
      observed: DataPageAccessDenials.capture(PAGE_ACCOUNT),
    }),
  ).toBe(true);
  expect(DataPageAccessDenials.has(PAGE_ACCOUNT)).toBe(false);
});

it("keeps offline denial when its acknowledgment cannot be stored", async () => {
  const { DataPageAccessDenials } = await import("./DataPageAccessDenials");
  DataPageAccessDenials.record(PAGE_ACCOUNT);
  const observed = DataPageAccessDenials.capture(PAGE_ACCOUNT);
  const storage = localStorage;
  vi.stubGlobal("localStorage", {
    getItem: storage.getItem.bind(storage),
    setItem: () => {
      throw new Error("Quota exceeded");
    },
  });
  expect(DataPageAccessDenials.acknowledge({ ...PAGE_ACCOUNT, observed })).toBe(
    true,
  );
  expect(DataPageAccessDenials.has(PAGE_ACCOUNT)).toBe(true);
  vi.resetModules();
  const { DataPageAccessDenials: recreated } =
    await import("./DataPageAccessDenials");
  expect(recreated.has(PAGE_ACCOUNT)).toBe(true);
});

it("rechecks a denial changed while its acknowledgment is being read", async () => {
  const { DataPageAccessDenials } = await import("./DataPageAccessDenials");
  DataPageAccessDenials.record(PAGE_ACCOUNT);
  DataPageAccessDenials.acknowledge({
    ...PAGE_ACCOUNT,
    observed: DataPageAccessDenials.capture(PAGE_ACCOUNT),
  });
  const storage = localStorage;
  vi.stubGlobal("localStorage", {
    setItem: storage.setItem.bind(storage),
    getItem: (key: string) => {
      const value = storage.getItem(key);
      if (key.endsWith(":allowed")) {
        DataPageAccessDenials.record(PAGE_ACCOUNT);
      }
      return value;
    },
  });
  expect(DataPageAccessDenials.has(PAGE_ACCOUNT)).toBe(true);
});
