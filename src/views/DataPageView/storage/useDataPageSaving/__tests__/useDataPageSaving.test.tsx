import { QueryClient } from "@tanstack/react-query";
import { act } from "@testing-library/react";
import { undo } from "@tiptap/pm/history";
import { PluginKey } from "@tiptap/pm/state";
import { describe, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import { createBrowserDataPageStore } from "@/views/DataPageView/storage/createBrowserDataPageStore/createBrowserDataPageStore";
import { createWorkspaceDataPageStore } from "@/views/DataPageView/storage/createWorkspaceDataPageStore/createWorkspaceDataPageStore";
import { setUpSavingTest } from "./useDataPageSavingFixture";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DataPageDraftClientApi } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient.types";
import type { SaveDataPageResult } from "@/views/DataPageView/storage/DataPageStore.types";

describe("useDataPageSaving", () => {
  it("saves a type-only edit and saves the previous type after undo", async () => {
    const { editor, result, save } = setUpSavingTest();
    save.mockResolvedValueOnce({ status: "saved", revision: 5 });
    await act(async () => {
      editor.view.dispatch(
        editor.state.tr.setDocAttribute("pageType", "article"),
      );
      await result.current.saveNow();
    });
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0]?.slice(1)).toEqual([4, "article"]);

    await act(async () => {
      expect(undo(editor.state, editor.view.dispatch)).toBe(true);
      await result.current.saveNow();
    });
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1]?.slice(1)).toEqual([5, "blank"]);
    expect(save.mock.calls[1]?.[0]).toEqual(save.mock.calls[0]?.[0]);
  });

  it("hands the page over only once on repeated pagehide events", async () => {
    const { change, save, saveWhileClosing } = setUpSavingTest();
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
    const { editor, unmount } = setUpSavingTest({ store });
    // The editor's loaded revision is four for this harness.
    localStorage.setItem(
      key,
      JSON.stringify({
        document: DataPageDocument.toJson(DataPageDocument.makeEmpty()),
        revision: 4,
      }),
    );
    act(() => {
      editor.commands.insertContent("Saved at pagehide");
      window.dispatchEvent(new Event("pagehide"));
    });
    expect(JSON.parse(localStorage.getItem(key)!).revision).toBe(5);
    expect(localStorage.getItem(key)).toContain("Saved at pagehide");
    await act(async () => {
      await Promise.resolve();
    });
    unmount();
    localStorage.removeItem(key);
  });

  it("flushes once on unmount and never retries a failure afterward", async () => {
    const { change, save, unmount } = setUpSavingTest();
    save.mockResolvedValue({ status: "failed" });
    change();
    unmount();
    await vi.advanceTimersByTimeAsync(120_000);
    window.dispatchEvent(new Event("online"));
    window.dispatchEvent(new Event("pagehide"));
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("saves the clean edit after unmount destroys the view during an earlier save", async () => {
    const { change, editor, save, unmount } = setUpSavingTest({ strict: true });
    editor.registerPlugin(
      AddLine.createPlugin({
        pluginKey: new PluginKey(),
        isSearch: () => {
          return true;
        },
      }),
    );
    const first = Promise.withResolvers<SaveDataPageResult>();
    save
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce({ status: "saved", revision: 6 });
    change();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    act(() => {
      editor.commands.insertContent(" revised");
      editor.view.dispatch(
        editor.state.tr.setDocAttribute("pageType", "article"),
      );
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
    expect(save.mock.calls[1]?.[2]).toBe("article");
    expect(save.mock.calls[1]?.[0].blocks).toMatchObject([
      {
        type: "paragraph",
        content: [{ type: "text", text: "A sentence revised" }],
      },
    ]);
  });

  it("resumes automatic saving after StrictMode rehearses cleanup", async () => {
    const { change, save, result } = setUpSavingTest({ strict: true });
    change();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(save).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe("saved");
  });

  it("saves a waiting edit immediately when the network returns", async () => {
    const { change, save } = setUpSavingTest();
    change();
    await act(async () => {
      window.dispatchEvent(new Event("online"));
    });
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("checks the page again when restored from the back-forward cache", async () => {
    const { change, save } = setUpSavingTest();
    change();
    act(() => {
      window.dispatchEvent(new Event("pagehide"));
    });
    await act(async () => {
      const event = Object.assign(new Event("pageshow"), { persisted: true });
      window.dispatchEvent(event);
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("marks the editor and its accessible DOM read-only on stale", async () => {
    const { change, save, editor } = setUpSavingTest();
    save.mockResolvedValueOnce({ status: "stale" });
    change();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(editor.isEditable).toBe(false);
    expect(editor.view.dom.getAttribute("aria-readonly")).toBe("true");
  });

  it("does not save a temporary add-menu slash or include it in a real save", async () => {
    const { change, save, editor, result } = setUpSavingTest();
    act(() => {
      AddLine.open(editor.view, 0);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(save).not.toHaveBeenCalled();
    act(() => {
      AddLine.close({ view: editor.view });
    });
    change();
    act(() => {
      AddLine.open(editor.view, 0);
    });
    await act(async () => {
      await result.current.saveNow();
    });
    expect(save).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(save.mock.calls[0]?.[0])).not.toContain("/");
  });

  it.each(["timer", "cleanup"])(
    "expires the old account's store before a delayed %s save",
    async (trigger) => {
      const accountId = "34000000-0000-4000-8000-000000000003" as User.Id;
      let currentAccountId = accountId;
      const client = {
        getDraft: vi.fn<DataPageDraftClientApi["getDraft"]>(),
        saveDraft: vi.fn<DataPageDraftClientApi["saveDraft"]>(),
        saveDraftWhileClosing:
          vi.fn<DataPageDraftClientApi["saveDraftWhileClosing"]>(),
      };
      const store = createWorkspaceDataPageStore({
        accountId,
        dataPageId: "34000000-0000-4000-8000-000000000001" as DataPage.Id,
        workspaceId: "34000000-0000-4000-8000-000000000002" as Workspace.Id,
        queryClient: new QueryClient(),
        client,
        getCurrentAccountId: async () => {
          return currentAccountId;
        },
      });
      const { change, unmount } = setUpSavingTest({ store });
      change();
      currentAccountId = "account-b" as User.Id;
      if (trigger === "timer") {
        await act(async () => {
          await vi.advanceTimersByTimeAsync(1000);
        });
      }
      unmount();
      await vi.advanceTimersByTimeAsync(120_000);
      expect(
        store.saveWhileClosing?.(DataPageDocument.makeEmpty(), 4, "blank"),
      ).toBe(false);
      expect(client.saveDraft).not.toHaveBeenCalled();
      expect(client.saveDraftWhileClosing).not.toHaveBeenCalled();
    },
  );
});
