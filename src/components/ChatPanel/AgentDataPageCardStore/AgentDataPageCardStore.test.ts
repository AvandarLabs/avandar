// @vitest-environment jsdom
/** Behavioral tests for the per-session data page card status store. */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AgentDataPageCardStore,
  useAgentDataPageCardStatus,
} from "@/components/ChatPanel/AgentDataPageCardStore/AgentDataPageCardStore";
import { renderHook } from "@/test-utils";

const IDENTITY = { workspaceId: "ws-1", userId: "user-1", sessionId: "s-1" };
const CONFIRMED = {
  status: "confirmed",
  dataPageId: "d-1",
  dataPageName: "COVID 2022",
  isUnsaved: false,
  isReported: false,
} as const;

function _statusOf(cardId: string) {
  return renderHook(() => {
    return useAgentDataPageCardStatus(IDENTITY, cardId);
  }).result.current;
}

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe("AgentDataPageCardStore", () => {
  it("stores a status per card and session", () => {
    AgentDataPageCardStore.setStatus(IDENTITY, "card-1", CONFIRMED);

    expect(_statusOf("card-1")).toEqual(CONFIRMED);
    expect(
      AgentDataPageCardStore.listUnreported({
        ...IDENTITY,
        sessionId: "s-2",
      }),
    ).toEqual([]);
  });

  it("lists resolved cards the agent has not heard about, then marks them", () => {
    AgentDataPageCardStore.setStatus(IDENTITY, "card-1", CONFIRMED);
    AgentDataPageCardStore.setStatus(IDENTITY, "card-2", {
      status: "failed",
      reason: "network",
    });
    AgentDataPageCardStore.setStatus(IDENTITY, "card-3", {
      status: "cancelled",
      isReported: false,
    });

    expect(
      AgentDataPageCardStore.listUnreported(IDENTITY).map((entry) => {
        return entry.cardId;
      }),
    ).toEqual(["card-1", "card-3"]);

    AgentDataPageCardStore.markReported(IDENTITY, ["card-1", "card-3"]);

    expect(AgentDataPageCardStore.listUnreported(IDENTITY)).toEqual([]);
  });

  it("drops a stored entry that is not a status", () => {
    window.localStorage.setItem(
      "ava.chat.dataPageCards.ws-1.user-1.s-1",
      JSON.stringify({ "card-1": { status: "exploded" }, "card-2": CONFIRMED }),
    );

    expect(AgentDataPageCardStore.listUnreported(IDENTITY)).toEqual([
      { cardId: "card-2", status: CONFIRMED },
    ]);
  });

  it("returns false and keeps the old value when storage refuses a write", () => {
    AgentDataPageCardStore.setStatus(IDENTITY, "card-1", CONFIRMED);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });

    expect(
      AgentDataPageCardStore.setStatus(IDENTITY, "card-1", {
        status: "cancelled",
        isReported: false,
      }),
    ).toBe(false);
    expect(_statusOf("card-1")).toEqual(CONFIRMED);
  });

  it("makes a failed card pending again", () => {
    AgentDataPageCardStore.setStatus(IDENTITY, "card-1", {
      status: "failed",
      reason: "network",
    });

    AgentDataPageCardStore.clearStatus(IDENTITY, "card-1");

    expect(_statusOf("card-1")).toBeUndefined();
  });

  it("keeps a failed map_unavailable card status without reporting it", () => {
    AgentDataPageCardStore.setStatus(IDENTITY, "card-map", {
      status: "failed",
      reason: "map_unavailable",
    });

    expect(_statusOf("card-map")).toEqual({
      status: "failed",
      reason: "map_unavailable",
    });
    expect(AgentDataPageCardStore.listUnreported(IDENTITY)).toEqual([]);
  });

  it("tells subscribers when a status changes", () => {
    const listener = vi.fn();
    const unsubscribe = AgentDataPageCardStore.subscribe(listener);

    AgentDataPageCardStore.setStatus(IDENTITY, "card-1", CONFIRMED);
    unsubscribe();
    AgentDataPageCardStore.clear(IDENTITY);

    expect(listener).toHaveBeenCalledTimes(1);
  });
});
