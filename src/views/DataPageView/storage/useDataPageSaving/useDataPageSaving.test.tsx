import { QueryClient } from "@tanstack/react-query";
import { act, cleanup, renderHook } from "@testing-library/react";
import { Editor } from "@tiptap/core";
import { PluginKey } from "@tiptap/pm/state";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createDataPageNodes } from "@/views/DataPageView/document/createDataPageNodes";
import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { DataPageUpkeep } from "@/views/DataPageView/editor/DataPageUpkeep/DataPageUpkeep";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { createBrowserDataPageStore } from "@/views/DataPageView/storage/createBrowserDataPageStore/createBrowserDataPageStore";
import { createWorkspaceDataPageStore } from "@/views/DataPageView/storage/createWorkspaceDataPageStore/createWorkspaceDataPageStore";
import { useDataPageSaving } from "./useDataPageSaving";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DataPageDraftClientApi } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient.types";
import type {
  DataPageStore,
  SaveDataPageResult,
} from "@/views/DataPageView/storage/DataPageStore.types";
import type { ReactNode } from "react";

const editors: Editor[] = [];

/** Happy DOM does not set the browser's isTrusted flag on dispatched events. */
function _dispatchBrowserUnload(): Event {
  const event = Object.assign(new Event("beforeunload", { cancelable: true }), {
    isTrusted: true,
  });
  window.dispatchEvent(event);
  return event;
}

function _setUp(options: { store?: DataPageStore; strict?: boolean; isReadOnly?: boolean } = {}) {
  const save = vi.fn<DataPageStore["save"]>().mockResolvedValue({ status: "saved", revision: 5 });
  const saveWhileClosing = vi.fn(() => true);
  const store = options.store ?? { save, saveWhileClosing, load: vi.fn() };
  const editor = new Editor({
    extensions: [...createDataPageNodes(), DataPageUpkeep],
    content: DataPageEditorAdapter.toEditor(DataPageDocument.makeEmpty()),
  });
  editors.push(editor);
  const hook = renderHook(() => useDataPageSaving({
    editor, store, revision: 4, isReadOnly: options.isReadOnly ?? false,
  }), {
    wrapper: ({ children }: { children: ReactNode }) => options.strict ? <StrictMode>{children}</StrictMode> : children,
  });
  const change = () => {
    act(() => {
      editor.commands.insertContent("A sentence");
    });
  };
  return { ...hook, editor, save, saveWhileClosing, change };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  editors.splice(0).forEach((editor) => editor.destroy());
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("useDataPageSaving", () => {
  it("hands the page over only once on repeated pagehide events", async () => {
    const { change, save, saveWhileClosing } = _setUp();
    change();
    await act(async () => {
      window.dispatchEvent(new Event("pagehide"));
      window.dispatchEvent(new Event("pagehide"));
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(saveWhileClosing).toHaveBeenCalledTimes(1);
    expect(save).not.toHaveBeenCalled();
  });

  it("writes the development page synchronously when pagehide has no handoff", async () => {
    const key = "data-page-saving-hook-test";
    localStorage.removeItem(key);
    const store = createBrowserDataPageStore({ key });
    const { editor, unmount } = _setUp({ store });
    // The editor's loaded revision is four for this harness.
    localStorage.setItem(key, JSON.stringify({ document: DataPageDocument.toJson(DataPageDocument.makeEmpty()), revision: 4 }));
    act(() => {
      editor.commands.insertContent("Saved at pagehide");
      window.dispatchEvent(new Event("pagehide"));
    });
    expect(JSON.parse(localStorage.getItem(key)!).revision).toBe(5);
    expect(localStorage.getItem(key)).toContain("Saved at pagehide");
    await act(async () => { await Promise.resolve(); });
    unmount();
    localStorage.removeItem(key);
  });

  it("flushes once on unmount and never retries a failure afterward", async () => {
    const { change, save, unmount } = _setUp();
    save.mockResolvedValue({ status: "failed" });
    change();
    unmount();
    await vi.advanceTimersByTimeAsync(120_000);
    window.dispatchEvent(new Event("online"));
    window.dispatchEvent(new Event("pagehide"));
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("saves the clean edit after unmount destroys the view during an earlier save", async () => {
    const { change, editor, save, unmount } = _setUp({ strict: true });
    editor.registerPlugin(AddLine.createPlugin({
      pluginKey: new PluginKey(),
      isSearch: () => true,
    }));
    const first = Promise.withResolvers<SaveDataPageResult>();
    save.mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce({ status: "saved", revision: 6 });
    change();
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    act(() => {
      editor.commands.insertContent(" revised");
      AddLine.open(editor.view, 0);
    });
    expect(editor.getText()).toContain("/");
    unmount();
    editor.destroy();
    expect(save).toHaveBeenCalledTimes(1);

    first.resolve({ status: "saved", revision: 5 });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1]?.[1]).toBe(5);
    expect(save.mock.calls[1]?.[0].blocks).toMatchObject([
      { type: "paragraph", content: [{ type: "text", text: "A sentence revised" }] },
    ]);
  });

  it("resumes automatic saving after StrictMode rehearses cleanup", async () => {
    const { change, save, result } = _setUp({ strict: true });
    change();
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(save).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe("saved");
  });

  it("saves a waiting edit immediately when the network returns", async () => {
    const { change, save } = _setUp();
    change();
    await act(async () => { window.dispatchEvent(new Event("online")); });
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("checks the page again when restored from the back-forward cache", async () => {
    const { change, save } = _setUp();
    change();
    act(() => { window.dispatchEvent(new Event("pagehide")); });
    await act(async () => {
      const event = Object.assign(new Event("pageshow"), { persisted: true });
      window.dispatchEvent(event);
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("holds an update probe until the ordinary save finishes without handing over the edit", async () => {
    const { change, save, saveWhileClosing, result } = _setUp();
    const probe = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    change();
    expect(probe()).toBe(true);
    expect(probe()).toBe(true);
    expect(saveWhileClosing).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(save).toHaveBeenCalledTimes(1);
    expect(result.current).toMatchObject({ status: "saved", revision: 5 });
    expect(probe()).toBe(false);
  });

  it("hands over a waiting change only once across repeated beforeunload and pagehide", async () => {
    const { change, save, saveWhileClosing } = _setUp();
    expect(_dispatchBrowserUnload().defaultPrevented).toBe(false);
    expect(saveWhileClosing).not.toHaveBeenCalled();
    change();
    expect(_dispatchBrowserUnload().defaultPrevented).toBe(false);
    expect(_dispatchBrowserUnload().defaultPrevented).toBe(false);
    expect(saveWhileClosing).toHaveBeenCalledTimes(1);
    await act(async () => {
      window.dispatchEvent(new Event("pagehide"));
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(saveWhileClosing).toHaveBeenCalledTimes(1);
    expect(save).not.toHaveBeenCalled();
  });

  it("keeps the normal save scheduled when another guard cancels navigation", async () => {
    const { change, save, saveWhileClosing, result } = _setUp();
    change();
    window.addEventListener("beforeunload", (event) => event.preventDefault(), { once: true });
    expect(_dispatchBrowserUnload().defaultPrevented).toBe(true);
    expect(saveWhileClosing).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(save).toHaveBeenCalledTimes(1);
    expect(result.current).toMatchObject({ status: "saved", revision: 5 });
  });

  it("warns for an unconfirmed web close and reconciles its save after Stay", async () => {
    const accountId = "34000000-0000-4000-8000-000000000003" as User.Id;
    const dataPageId = "34000000-0000-4000-8000-000000000001" as DataPage.Id;
    const client = {
      getDraft: vi.fn<DataPageDraftClientApi["getDraft"]>(),
      saveDraft: vi.fn<DataPageDraftClientApi["saveDraft"]>()
        .mockResolvedValueOnce({ status: "stale" })
        .mockResolvedValueOnce({ status: "saved", revision: 6 }),
      saveDraftWhileClosing: vi.fn<DataPageDraftClientApi["saveDraftWhileClosing"]>().mockReturnValue(true),
    };
    const store = createWorkspaceDataPageStore({
      accountId,
      dataPageId,
      workspaceId: "34000000-0000-4000-8000-000000000002" as Workspace.Id,
      queryClient: new QueryClient(),
      client,
      getCurrentAccountId: async () => accountId,
    });
    const { change, result } = _setUp({ store });
    change();
    expect(_dispatchBrowserUnload().defaultPrevented).toBe(true);
    const [first] = client.saveDraftWhileClosing.mock.calls[0]!;
    expect(first.expectedRevision).toBe(4);
    client.getDraft.mockResolvedValueOnce({
      dataPageId,
      document: DataPageDocument.toJson(first.document),
      revision: 5,
      updatedAt: "2026-12-30T00:00:00Z",
      updatedBy: accountId,
    });

    change();
    expect(_dispatchBrowserUnload().defaultPrevented).toBe(true);
    expect(client.saveDraftWhileClosing).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(client.saveDraft.mock.calls.map(([request]) => request.expectedRevision)).toEqual([4, 5]);
    expect(client.saveDraft.mock.calls[1]?.[0].document).not.toEqual(first.document);
    expect(result.current).toMatchObject({ status: "saved", revision: 6 });
    expect(_dispatchBrowserUnload().defaultPrevented).toBe(false);

    change();
    expect(_dispatchBrowserUnload().defaultPrevented).toBe(true);
    expect(client.saveDraftWhileClosing).toHaveBeenCalledTimes(2);
    expect(client.saveDraftWhileClosing.mock.calls[1]?.[0].expectedRevision).toBe(6);
    window.dispatchEvent(new Event("pagehide"));
    expect(client.saveDraftWhileClosing).toHaveBeenCalledTimes(2);
  });

  it("warns when the transport refuses a closing save and keeps the edit pending", async () => {
    const { change, save, saveWhileClosing } = _setUp();
    saveWhileClosing.mockReturnValue(false);
    change();
    expect(_dispatchBrowserUnload().defaultPrevented).toBe(true);
    expect(saveWhileClosing).toHaveBeenCalledTimes(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("lets a desktop closing handoff proceed without confirmation", () => {
    document.documentElement.dataset.avaPlatform = "desktop";
    try {
      const accountId = "34000000-0000-4000-8000-000000000003" as User.Id;
      const client = {
        getDraft: vi.fn<DataPageDraftClientApi["getDraft"]>(),
        saveDraft: vi.fn<DataPageDraftClientApi["saveDraft"]>(),
        saveDraftWhileClosing: vi.fn<DataPageDraftClientApi["saveDraftWhileClosing"]>().mockReturnValue(true),
      };
      const store = createWorkspaceDataPageStore({
        accountId,
        dataPageId: "34000000-0000-4000-8000-000000000001" as DataPage.Id,
        workspaceId: "34000000-0000-4000-8000-000000000002" as Workspace.Id,
        queryClient: new QueryClient(),
        client,
        getCurrentAccountId: async () => accountId,
      });
      const { change } = _setUp({ store });
      change();
      expect(_dispatchBrowserUnload().defaultPrevented).toBe(false);
      window.dispatchEvent(new Event("pagehide"));
      expect(client.saveDraftWhileClosing).toHaveBeenCalledTimes(1);
      expect(client.saveDraft).not.toHaveBeenCalled();
    } finally {
      delete document.documentElement.dataset.avaPlatform;
    }
  });

  it("keeps the development page guarded until its direct browser save completes", async () => {
    const key = "data-page-closing-hook-test";
    localStorage.setItem(key, JSON.stringify({ document: DataPageDocument.toJson(DataPageDocument.makeEmpty()), revision: 4 }));
    try {
      const { change, result, unmount } = _setUp({ store: createBrowserDataPageStore({ key }) });
      change();
      expect(_dispatchBrowserUnload().defaultPrevented).toBe(true);
      await act(async () => { await result.current.saveNow(); });
      expect(localStorage.getItem(key)).toContain("A sentence");
      expect(_dispatchBrowserUnload().defaultPrevented).toBe(false);
      unmount();
    } finally {
      localStorage.removeItem(key);
    }
  });

  it.each(["failed", "stale"] as const)(
    "warns before unload after a %s save without another handoff",
    async (status) => {
      const { change, save, saveWhileClosing, result } = _setUp();
      change();
      save.mockResolvedValueOnce({ status });
      await act(async () => { await result.current.saveNow(); });
      expect(_dispatchBrowserUnload().defaultPrevented).toBe(true);
      expect(saveWhileClosing).not.toHaveBeenCalled();
    },
  );

  it("warns before unload while the save is still running", async () => {
    const { change, saveWhileClosing, result } = _setUp();
    change();
    await act(async () => {
      const pending = result.current.saveNow();
      expect(_dispatchBrowserUnload().defaultPrevented).toBe(true);
      expect(saveWhileClosing).not.toHaveBeenCalled();
      await pending;
    });
  });

  it("marks the editor and its accessible DOM read-only on stale", async () => {
    const { change, save, editor } = _setUp();
    save.mockResolvedValueOnce({ status: "stale" });
    change();
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(editor.isEditable).toBe(false);
    expect(editor.view.dom.getAttribute("aria-readonly")).toBe("true");
  });

  it("does not save a temporary add-menu slash or include it in a real save", async () => {
    const { change, save, editor, result } = _setUp();
    act(() => { AddLine.open(editor.view, 0); });
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(save).not.toHaveBeenCalled();
    act(() => { AddLine.close({ view: editor.view }); });
    change();
    act(() => { AddLine.open(editor.view, 0); });
    await act(async () => { await result.current.saveNow(); });
    expect(save).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(save.mock.calls[0]?.[0])).not.toContain("/");
  });

  it.each(["timer", "cleanup"])("expires the old account's store before a delayed %s save", async (trigger) => {
    const accountId = "34000000-0000-4000-8000-000000000003" as User.Id;
    let currentAccountId = accountId;
    const client = {
      getDraft: vi.fn<DataPageDraftClientApi["getDraft"]>(),
      saveDraft: vi.fn<DataPageDraftClientApi["saveDraft"]>(),
      saveDraftWhileClosing: vi.fn<DataPageDraftClientApi["saveDraftWhileClosing"]>(),
    };
    const store = createWorkspaceDataPageStore({
      accountId,
      dataPageId: "34000000-0000-4000-8000-000000000001" as DataPage.Id,
      workspaceId: "34000000-0000-4000-8000-000000000002" as Workspace.Id,
      queryClient: new QueryClient(),
      client,
      getCurrentAccountId: async () => currentAccountId,
    });
    const { change, unmount } = _setUp({ store });
    change();
    currentAccountId = "account-b" as User.Id;
    if (trigger === "timer") {
      await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    }
    unmount();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(store.saveWhileClosing?.(DataPageDocument.makeEmpty(), 4)).toBe(false);
    expect(client.saveDraft).not.toHaveBeenCalled();
    expect(client.saveDraftWhileClosing).not.toHaveBeenCalled();
  });
});
