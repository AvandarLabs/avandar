// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { ChatContextTrayStore } from "@/components/ChatPanel/ChatContextTrayStore/ChatContextTrayStore";

const PAGE_ID = "a1b2c3d4-e5f6-4711-8abc-def012345678";
const IDENTITY = { workspaceId: "ws-1", userId: "user-1" };

afterEach(() => {
  window.localStorage.clear();
});

describe("ChatContextTrayStore, a tray from an older version", () => {
  it.each(["s-1", undefined])("keeps what was attached (%s)", (sessionId) => {
    window.localStorage.setItem(
      ChatContextTrayStore.storageKey({ ...IDENTITY, sessionId }),
      JSON.stringify({
        refs: [
          { gadgetType: "dashboard", gadgetId: PAGE_ID, subId: null },
          { gadgetType: "dashboard_tile", gadgetId: PAGE_ID, subId: "b-1" },
        ],
      }),
    );

    expect(ChatContextTrayStore.read({ ...IDENTITY, sessionId })).toEqual([
      { gadgetType: "data_page", gadgetId: PAGE_ID, subId: null },
      { gadgetType: "data_page_tile", gadgetId: PAGE_ID, subId: "b-1" },
    ]);
  });
});
