// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { AgentDataPageCardStore } from "@/components/ChatPanel/AgentDataPageCardStore/AgentDataPageCardStore";

const IDENTITY = { workspaceId: "ws-1", userId: "user-1", sessionId: "s-1" };
const OLD_KEY = "ava.chat.dashboardCards.ws-1.user-1.s-1";
const NEW_KEY = "ava.chat.dataPageCards.ws-1.user-1.s-1";
const CANCELLED = { status: "cancelled", isReported: false } as const;

function _storeOldRecord(): void {
  window.localStorage.setItem(
    OLD_KEY,
    JSON.stringify({
      "card-1": {
        status: "confirmed",
        dashboardId: "d-1",
        dashboardName: "COVID 2022",
        isUnsaved: false,
        isReported: false,
      },
    }),
  );
}

afterEach(() => {
  window.localStorage.clear();
});

describe("AgentDataPageCardStore, a record from an older version", () => {
  it("knows that a card was already added", () => {
    _storeOldRecord();

    expect(AgentDataPageCardStore.listUnreported(IDENTITY)).toEqual([
      {
        cardId: "card-1",
        status: {
          status: "confirmed",
          dataPageId: "d-1",
          dataPageName: "COVID 2022",
          isUnsaved: false,
          isReported: false,
        },
      },
    ]);
  });

  it("moves every card to the current key with the first write", () => {
    _storeOldRecord();

    AgentDataPageCardStore.setStatus(IDENTITY, "card-2", CANCELLED);

    expect(
      Object.keys(JSON.parse(window.localStorage.getItem(NEW_KEY) ?? "{}")),
    ).toEqual(["card-1", "card-2"]);
    expect(window.localStorage.getItem(OLD_KEY)).toBeNull();
  });

  it("forgets the old record when the session is closed", () => {
    _storeOldRecord();

    AgentDataPageCardStore.clear(IDENTITY);

    expect(AgentDataPageCardStore.listUnreported(IDENTITY)).toEqual([]);
    expect(window.localStorage.getItem(OLD_KEY)).toBeNull();
  });
});
