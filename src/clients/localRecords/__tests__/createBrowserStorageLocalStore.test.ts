// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BROWSER_PROJECT,
  createBrowserStorageLocalStore,
} from "@/clients/localRecords/createBrowserStorageLocalStore";
import { LocalRecordCaches } from "@/clients/localRecords/LocalRecordCaches";
import { useLocalRecords } from "@/clients/localRecords/useLocalRecords";
import { Logger } from "@/utils/Logger";

const ANA = {
  project: BROWSER_PROJECT,
  person: "ana",
  workspace: "workspace-1",
};

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe("createBrowserStorageLocalStore", () => {
  it.each([
    ["ChatThread/legacy", "ava.chat.thread.workspace-1.ana"],
    ["ChatThread/chat-1", "ava.chat.thread.workspace-1.ana.chat-1"],
    ["ChatSessionIndex/index", "ava.chat.sessions.workspace-1.ana"],
    ["ChatContextTray/legacy", "ava.chat.context.workspace-1.ana"],
    ["ChatContextTray/chat-1", "ava.chat.tray.workspace-1.ana.chat-1"],
    [
      "AgentDashboardCards/chat-1",
      "ava.chat.dashboardCards.workspace-1.ana.chat-1",
    ],
    [
      "CaseActivityDraft/case-1",
      "ava:case-activity-draft:ana:workspace-1:case-1",
    ],
  ])("keeps %s under the name %s", async (key, name) => {
    const store = createBrowserStorageLocalStore({ person: "ana" });
    await store.write(ANA, key, { text: "hello" });

    expect(window.localStorage.getItem(name)).toBe('{"text":"hello"}');
    expect(await store.read(ANA, key)).toEqual({ text: "hello" });
    await store.remove(ANA, key);
    expect(window.localStorage.length).toBe(0);
  });

  it("lists one kind of record of one person and workspace", async () => {
    const store = createBrowserStorageLocalStore({ person: "ana" });
    const other = createBrowserStorageLocalStore({ person: "ben" });
    await store.write(ANA, "ChatThread/legacy", { text: "old" });
    await store.write(ANA, "ChatThread/chat-1", { text: "hello" });
    await store.write(ANA, "ChatContextTray/chat-1", { refs: [] });
    await store.write({ ...ANA, workspace: "workspace-2" }, "ChatThread/x", {});
    await other.write({ ...ANA, person: "ben" }, "ChatThread/y", {});

    expect(await store.list(ANA, "ChatThread/")).toEqual([
      { key: "ChatThread/chat-1", value: { text: "hello" } },
      { key: "ChatThread/legacy", value: { text: "old" } },
    ]);
    await store.removeAll(ANA, "ChatThread/");
    expect(await store.list(ANA, "ChatThread/")).toEqual([]);
    expect(window.localStorage.length).toBe(3);
  });

  it("neither reads nor writes for anybody but its own person", async () => {
    const store = createBrowserStorageLocalStore({ person: "ana" });
    await store.write(ANA, "ChatThread/chat-1", { text: "hello" });
    const ben = { ...ANA, person: "ben" };

    expect(await store.read(ben, "ChatThread/chat-1")).toBeUndefined();
    expect(await store.list(ben, "ChatThread/")).toEqual([]);
    await expect(
      store.write(ben, "ChatThread/chat-1", {}),
    ).rejects.toMatchObject({ code: "wrong_person" });
  });

  it("shows a change that another tab made", async () => {
    const owner = { userId: "ana", workspaceId: "workspace-1" };
    const address = { owner, kind: "ChatThread" as const, rowId: "chat-1" };
    const close = LocalRecordCaches.open(owner);
    await LocalRecordCaches.write(address, { text: "this tab" });
    window.localStorage.setItem(
      "ava.chat.thread.workspace-1.ana.chat-1",
      '{"text":"other tab"}',
    );

    expect(LocalRecordCaches.read(address)).toEqual({ text: "other tab" });
    close();
  });

  it("shows what another tab wrote after storage refused a change of this tab", async () => {
    const owner = { userId: "ana", workspaceId: "workspace-1" };
    const address = { owner, kind: "ChatThread" as const, rowId: "chat-1" };
    const close = LocalRecordCaches.open(owner);
    await LocalRecordCaches.write(address, { count: 1 });
    vi.spyOn(Logger, "error").mockImplementation(() => {});
    const setItem = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new DOMException("full", "QuotaExceededError");
      });
    await LocalRecordCaches.write(address, { count: 2 });
    setItem.mockRestore();
    expect(LocalRecordCaches.read(address)).toEqual({ count: 2 });

    window.localStorage.setItem(
      "ava.chat.thread.workspace-1.ana.chat-1",
      '{"count":10}',
    );
    expect(LocalRecordCaches.read(address)).toEqual({ count: 10 });
    await LocalRecordCaches.update(address, (current) => {
      return { count: (current as { count: number }).count + 1 };
    });
    expect(LocalRecordCaches.read(address)).toEqual({ count: 11 });
    close();
  });

  it("rejects a write that does not fit without naming its owner", async () => {
    const store = createBrowserStorageLocalStore({ person: "ana" });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation((name) => {
      throw new DOMException(
        `Setting the value of '${name}' exceeded the quota.`,
        "QuotaExceededError",
      );
    });

    await expect(store.write(ANA, "ChatThread/chat-1", {})).rejects.toThrow(
      /^Browser storage refused a record: QuotaExceededError\.$/,
    );
  });

  it("is failed while the browser blocks its storage", () => {
    const owner = { userId: "ana", workspaceId: "workspace-1" };
    expect(LocalRecordCaches.getStatus(owner)).toBe("ready");
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(LocalRecordCaches.getStatus(owner)).toBe("failed");
  });

  it("shows the records again on a retry after the browser blocked them", async () => {
    vi.spyOn(Logger, "error").mockImplementation(() => {});
    const { result, rerender } = renderHook(() => {
      return useLocalRecords({ userId: "ana", workspaceId: "workspace-1" });
    });
    expect(result.current.status).toBe("ready");
    const getItem = vi
      .spyOn(Storage.prototype, "getItem")
      .mockImplementation(() => {
        throw new Error("blocked");
      });
    rerender();
    expect(result.current.status).toBe("failed");

    await act(async () => {
      result.current.retry();
    });
    expect(result.current.status).toBe("failed");

    getItem.mockRestore();
    await act(async () => {
      result.current.retry();
    });
    expect(result.current.status).toBe("ready");
  });
});
