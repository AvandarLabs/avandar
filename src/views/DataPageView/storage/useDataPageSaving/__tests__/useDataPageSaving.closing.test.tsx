import { QueryClient } from "@tanstack/react-query";
import { act } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { createBrowserDataPageStore } from "@/views/DataPageView/storage/createBrowserDataPageStore/createBrowserDataPageStore";
import { createWorkspaceDataPageStore } from "@/views/DataPageView/storage/createWorkspaceDataPageStore/createWorkspaceDataPageStore";
import {
  setUpSavingTest,
  dispatchBrowserUnload,
} from "./useDataPageSavingFixture";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DataPageDraftClientApi } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient.types";

describe("useDataPageSaving", () => {
  it("holds an update probe until the ordinary save finishes without handing over the edit", async () => {
    const { change, save, saveWhileClosing, result } = setUpSavingTest();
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
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(save).toHaveBeenCalledTimes(1);
    expect(result.current).toMatchObject({ status: "saved", revision: 5 });
    expect(probe()).toBe(false);
  });

  it("hands over a waiting change only once across repeated beforeunload and pagehide", async () => {
    const { change, save, saveWhileClosing } = setUpSavingTest();
    expect(dispatchBrowserUnload().defaultPrevented).toBe(false);
    expect(saveWhileClosing).not.toHaveBeenCalled();
    change();
    expect(dispatchBrowserUnload().defaultPrevented).toBe(false);
    expect(dispatchBrowserUnload().defaultPrevented).toBe(false);
    expect(saveWhileClosing).toHaveBeenCalledTimes(1);
    await act(async () => {
      window.dispatchEvent(new Event("pagehide"));
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(saveWhileClosing).toHaveBeenCalledTimes(1);
    expect(save).not.toHaveBeenCalled();
  });

  it("hands over a type-only change on pagehide", () => {
    const { editor, saveWhileClosing } = setUpSavingTest();
    act(() => {
      editor.view.dispatch(
        editor.state.tr.setDocAttribute("pageType", "article"),
      );
      window.dispatchEvent(new Event("pagehide"));
    });
    expect(saveWhileClosing).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ header: { title: "" } }),
      4,
      "article",
    );
  });

  it("keeps the normal save scheduled when another guard cancels navigation", async () => {
    const { change, save, saveWhileClosing, result } = setUpSavingTest();
    change();
    window.addEventListener(
      "beforeunload",
      (event) => {
        return event.preventDefault();
      },
      {
        once: true,
      },
    );
    expect(dispatchBrowserUnload().defaultPrevented).toBe(true);
    expect(saveWhileClosing).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(save).toHaveBeenCalledTimes(1);
    expect(result.current).toMatchObject({ status: "saved", revision: 5 });
  });

  it.each([
    { reply: "before", storedType: "article" },
    { reply: "during", storedType: "blank" },
  ] as const)(
    "saves the next edit after Stay when the closing save replies $reply the ordinary retry",
    async ({ reply, storedType }) => {
      const accountId = "34000000-0000-4000-8000-000000000003" as User.Id;
      const dataPageId = "34000000-0000-4000-8000-000000000001" as DataPage.Id;
      const closing = Promise.withResolvers<number | undefined>();
      const client = {
        getDraft: vi
          .fn<DataPageDraftClientApi["getDraft"]>()
          .mockResolvedValueOnce({
            dataPageId,
            document: DataPageDocument.toJson(DataPageDocument.makeEmpty()),
            revision: 4,
            updatedAt: new Date().toISOString(),
            updatedBy: accountId,
            pageType: "blank",
          }),
        saveDraft: vi
          .fn<DataPageDraftClientApi["saveDraft"]>()
          .mockResolvedValueOnce({ status: "saved", revision: 5 })
          .mockImplementation(async ({ expectedRevision }) => {
            return expectedRevision === 6
              ? { status: "saved", revision: 7 }
              : { status: "stale" };
          }),
        saveDraftWhileClosing: vi
          .fn<DataPageDraftClientApi["saveDraftWhileClosing"]>()
          .mockImplementation(({ onHandoff }) => {
            onHandoff?.(closing.promise);
            return true;
          }),
      };
      const store = createWorkspaceDataPageStore({
        accountId,
        dataPageId,
        workspaceId: "34000000-0000-4000-8000-000000000002" as Workspace.Id,
        queryClient: new QueryClient(),
        client,
        getCurrentAccountId: async () => {
          return accountId;
        },
      });
      await store.load();
      const { change, editor, result } = setUpSavingTest({ store });
      await act(async () => {
        editor.view.dispatch(
          editor.state.tr.setDocAttribute("pageType", "article"),
        );
        await result.current.saveNow();
      });
      expect(result.current).toMatchObject({ status: "saved", revision: 5 });
      expect(client.saveDraft.mock.lastCall?.[0].pageType).toBe("article");
      change();
      expect(dispatchBrowserUnload().defaultPrevented).toBe(true);
      const [first] = client.saveDraftWhileClosing.mock.calls[0]!;
      expect(first.expectedRevision).toBe(5);
      expect(first).not.toHaveProperty("pageType");
      client.getDraft.mockResolvedValue({
        dataPageId,
        document: DataPageDocument.toJson(first.document),
        revision: 6,
        updatedAt: "2026-12-30T00:00:00Z",
        updatedBy: accountId,
        pageType: storedType,
      });
      if (reply === "before") {
        closing.resolve(6);
      }

      change();
      expect(dispatchBrowserUnload().defaultPrevented).toBe(true);
      expect(client.saveDraftWhileClosing).toHaveBeenCalledTimes(1);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
        if (reply === "during") {
          closing.resolve(6);
        }
      });
      expect(result.current).toMatchObject({ status: "saved", revision: 7 });
      expect(editor.isEditable).toBe(true);
      const edits = client.saveDraft.mock.calls.slice(1).map(([request]) => {
        return request;
      });
      expect(
        edits.map((request) => {
          return request.expectedRevision;
        }),
      ).toEqual(reply === "before" ? [6] : [5, 6]);
      edits.forEach((request) => {
        expect(request).not.toHaveProperty("pageType");
      });
      expect(edits.at(-1)?.document).not.toEqual(first.document);
      expect(dispatchBrowserUnload().defaultPrevented).toBe(false);

      change();
      expect(dispatchBrowserUnload().defaultPrevented).toBe(true);
      expect(client.saveDraftWhileClosing).toHaveBeenCalledTimes(2);
      expect(
        client.saveDraftWhileClosing.mock.calls[1]?.[0].expectedRevision,
      ).toBe(7);
      window.dispatchEvent(new Event("pagehide"));
      expect(client.saveDraftWhileClosing).toHaveBeenCalledTimes(2);
    },
  );

  it("warns when the transport refuses a closing save and keeps the edit pending", async () => {
    const { change, save, saveWhileClosing } = setUpSavingTest();
    saveWhileClosing.mockReturnValue(false);
    change();
    expect(dispatchBrowserUnload().defaultPrevented).toBe(true);
    expect(saveWhileClosing).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("lets a desktop closing handoff proceed without confirmation", () => {
    document.documentElement.dataset.avaPlatform = "desktop";
    try {
      const accountId = "34000000-0000-4000-8000-000000000003" as User.Id;
      const client = {
        getDraft: vi.fn<DataPageDraftClientApi["getDraft"]>(),
        saveDraft: vi.fn<DataPageDraftClientApi["saveDraft"]>(),
        saveDraftWhileClosing: vi
          .fn<DataPageDraftClientApi["saveDraftWhileClosing"]>()
          .mockReturnValue(true),
      };
      const store = createWorkspaceDataPageStore({
        accountId,
        dataPageId: "34000000-0000-4000-8000-000000000001" as DataPage.Id,
        workspaceId: "34000000-0000-4000-8000-000000000002" as Workspace.Id,
        queryClient: new QueryClient(),
        client,
        getCurrentAccountId: async () => {
          return accountId;
        },
      });
      const { change } = setUpSavingTest({ store });
      change();
      expect(dispatchBrowserUnload().defaultPrevented).toBe(false);
      window.dispatchEvent(new Event("pagehide"));
      expect(client.saveDraftWhileClosing).toHaveBeenCalledTimes(1);
      expect(client.saveDraft).not.toHaveBeenCalled();
    } finally {
      delete document.documentElement.dataset.avaPlatform;
    }
  });

  it("keeps the development page guarded until its direct browser save completes", async () => {
    const key = "data-page-closing-hook-test";
    localStorage.setItem(
      key,
      JSON.stringify({
        document: DataPageDocument.toJson(DataPageDocument.makeEmpty()),
        revision: 4,
      }),
    );
    try {
      const { change, result, unmount } = setUpSavingTest({
        store: createBrowserDataPageStore({ key }),
      });
      change();
      expect(dispatchBrowserUnload().defaultPrevented).toBe(true);
      await act(async () => {
        await result.current.saveNow();
      });
      expect(localStorage.getItem(key)).toContain("A sentence");
      expect(dispatchBrowserUnload().defaultPrevented).toBe(false);
      unmount();
    } finally {
      localStorage.removeItem(key);
    }
  });

  it.each(["failed", "stale"] as const)(
    "warns before unload after a %s save without another handoff",
    async (status) => {
      const { change, save, saveWhileClosing, result } = setUpSavingTest();
      change();
      save.mockResolvedValueOnce({ status });
      await act(async () => {
        await result.current.saveNow();
      });
      expect(dispatchBrowserUnload().defaultPrevented).toBe(true);
      expect(saveWhileClosing).not.toHaveBeenCalled();
    },
  );

  it("warns before unload while the save is still running", async () => {
    const { change, saveWhileClosing, result } = setUpSavingTest();
    change();
    await act(async () => {
      const pending = result.current.saveNow();
      expect(dispatchBrowserUnload().defaultPrevented).toBe(true);
      expect(saveWhileClosing).not.toHaveBeenCalled();
      await pending;
    });
  });
});
