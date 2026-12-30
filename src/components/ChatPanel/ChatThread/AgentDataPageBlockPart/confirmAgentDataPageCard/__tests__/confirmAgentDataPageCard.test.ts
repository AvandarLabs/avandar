// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAgentDataPageCardStatus } from "@/components/ChatPanel/AgentDataPageCardStore/AgentDataPageCardStore";
import { confirmAgentDataPageCard } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/confirmAgentDataPageCard/confirmAgentDataPageCard";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { renderHook } from "@/test-utils";
import type { DataPageEditorAppState } from "@/views/DataPagesApp/DataPageEditorStateManager/DataPageEditorStateManager";

const { appendMock, canEditWorkspaceDataPageMock, readChatMapMock, getByIdMock } =
  vi.hoisted(() => {
    return {
      getByIdMock: vi.fn(),
      appendMock: vi.fn(),
      canEditWorkspaceDataPageMock: vi.fn(),
      readChatMapMock: vi.fn(),
    };
  });

vi.mock("@/clients/dataPages/AgentDataPages/AgentDataPages", () => {
  return {
    AgentDataPages: {
      appendBlockToDataPage: appendMock,
      canEditWorkspaceDataPage: canEditWorkspaceDataPageMock,
    },
  };
});

vi.mock("@/clients/dataPages/DataPageClient/DataPageClient", () => ({
  DataPageClient: { getById: getByIdMock },
}));

vi.mock("@/clients/maps/readChatMap/readChatMap", () => {
  return { readChatMap: readChatMapMock };
});

vi.mock("@/lib/analytics/AnalyticsClient", () => {
  return { AnalyticsClient: { logEvent: vi.fn() } };
});

/** Editor content with two blocks. */
const EDITOR_DATA = {
  content: [
    { type: "Card", props: { id: "block-1", content: [], title: "First" } },
    { type: "Card", props: { id: "block-2", content: [], title: "Second" } },
  ],
} as DataPageEditorAppState["editorData"];

const IDENTITY = { workspaceId: "ws-1", userId: "user-1", sessionId: "s-1" };
const CARD = {
  version: 1 as const,
  cardId: "card-1",
  block: { kind: "HeadingBlock", text: "Deaths" } as const,
  candidates: [{ id: "d-1", name: "COVID 2022" }],
};

function _statusOf(cardId: string) {
  return renderHook(() => {
    return useAgentDataPageCardStatus(IDENTITY, cardId);
  }).result.current;
}

function _closedEditor(): {
  activeDataPageId: undefined;
  editorData: undefined;
  dispatch: { queuePendingBlock: ReturnType<typeof vi.fn> };
} {
  return {
    activeDataPageId: undefined,
    editorData: undefined,
    dispatch: { queuePendingBlock: vi.fn() },
  };
}

afterEach(() => {
  window.localStorage.clear();
  vi.resetAllMocks();
});

describe("confirmAgentDataPageCard", () => {
  beforeEach(() => {
    getByIdMock.mockResolvedValue({ id: "d-1", workspaceId: "ws-1", config: { content: [] } });
  });

  it("marks a stored card unavailable when its target now uses a draft", async () => {
    getByIdMock.mockResolvedValueOnce({ id: "d-1", workspaceId: "ws-1", config: {} });
    appendMock.mockResolvedValueOnce({ kind: "saved" });

    const result = await confirmAgentDataPageCard({
      card: CARD,
      dataPage: CARD.candidates[0]!,
      identity: IDENTITY,
      editor: _closedEditor(),
    });

    expect(result).toEqual({ status: "failed", reason: "unavailable" });
    expect(_statusOf(CARD.cardId)).toEqual(result);
    expect(appendMock).not.toHaveBeenCalled();
    expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();
  });

  it("keeps a stored card retryable if its page format cannot be checked", async () => {
    getByIdMock.mockRejectedValueOnce(new TypeError("No connection"));
    appendMock.mockResolvedValueOnce({ kind: "saved" });

    const result = await confirmAgentDataPageCard({
      card: CARD,
      dataPage: CARD.candidates[0]!,
      identity: IDENTITY,
      editor: _closedEditor(),
    });

    expect(result).toEqual({ status: "failed", reason: "network" });
    expect(appendMock).not.toHaveBeenCalled();
  });

  it("saves to the dashboard and records it confirmed", async () => {
    appendMock.mockResolvedValue({ kind: "saved" });

    await confirmAgentDataPageCard({
      card: CARD,
      dataPage: CARD.candidates[0]!,
      identity: IDENTITY,
      editor: _closedEditor(),
    });

    expect(appendMock).toHaveBeenCalledWith({
      workspaceId: "ws-1",
      dataPageId: "d-1",
      block: CARD.block,
    });
    expect(_statusOf("card-1")).toEqual({
      status: "confirmed",
      dataPageId: "d-1",
      dataPageName: "COVID 2022",
      isUnsaved: false,
      isReported: false,
    });
  });

  it("queues into the editor when the dashboard is open there now", async () => {
    const queuePendingBlock = vi.fn();

    await confirmAgentDataPageCard({
      card: CARD,
      dataPage: CARD.candidates[0]!,
      identity: IDENTITY,
      editor: {
        activeDataPageId: "d-1",
        editorData: EDITOR_DATA,
        dispatch: { queuePendingBlock },
      },
    });

    expect(appendMock).not.toHaveBeenCalled();
    expect(queuePendingBlock).toHaveBeenCalledWith(
      expect.objectContaining({ dataPageId: "d-1" }),
    );
    expect(_statusOf("card-1")).toEqual(
      expect.objectContaining({ status: "confirmed", isUnsaved: true }),
    );
  });

  it.each([
    [{ kind: "stale" }, "stale"],
    [{ kind: "failed" }, "network"],
    [{ kind: "unavailable" }, "unavailable"],
  ])("records %j as a failure", async (result, reason) => {
    appendMock.mockResolvedValue(result);

    await confirmAgentDataPageCard({
      card: CARD,
      dataPage: CARD.candidates[0]!,
      identity: IDENTITY,
      editor: _closedEditor(),
    });

    expect(_statusOf("card-1")).toEqual({
      status: "failed",
      reason,
    });
  });
  it("logs a block confirmed into the editor with the editor's count", async () => {
    await confirmAgentDataPageCard({
      card: CARD,
      dataPage: CARD.candidates[0]!,
      identity: IDENTITY,
      editor: {
        activeDataPageId: "d-1",
        editorData: EDITOR_DATA,
        dispatch: { queuePendingBlock: vi.fn() },
      },
    });

    expect(AnalyticsClient.logEvent).toHaveBeenCalledTimes(1);
    expect(AnalyticsClient.logEvent).toHaveBeenCalledWith({
      event: "data_page.block_added_via_chat",
      workspaceId: "ws-1",
      app: "data_pages",
      payload: {
        blockKind: "HeadingBlock",
        dataPageId: "d-1",
        blockCountAfter: 3,
      },
    });
  });

  it("logs a saved block with no count", async () => {
    appendMock.mockResolvedValue({ kind: "saved" });

    await confirmAgentDataPageCard({
      card: CARD,
      dataPage: CARD.candidates[0]!,
      identity: IDENTITY,
      editor: _closedEditor(),
    });

    expect(AnalyticsClient.logEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: { blockKind: "HeadingBlock", dataPageId: "d-1" },
      }),
    );
  });

  it("logs nothing for a failed save", async () => {
    appendMock.mockResolvedValueOnce({ kind: "failed" });
    await confirmAgentDataPageCard({
      card: CARD,
      dataPage: CARD.candidates[0]!,
      identity: IDENTITY,
      editor: _closedEditor(),
    });
    expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();
  });

  it("logs once when Retry succeeds after a failed save", async () => {
    appendMock.mockResolvedValueOnce({ kind: "failed" });
    const confirm = () => {
      return confirmAgentDataPageCard({
        card: CARD,
        dataPage: CARD.candidates[0]!,
        identity: IDENTITY,
        editor: _closedEditor(),
      });
    };

    await confirm();
    appendMock.mockResolvedValueOnce({ kind: "saved" });
    await confirm();

    expect(AnalyticsClient.logEvent).toHaveBeenCalledTimes(1);
  });

  describe("Map card rechecks", () => {
    const M1 = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
    const MAP_CARD = {
      version: 1 as const,
      cardId: "card-map",
      block: { kind: "Map", mapId: M1 } as const,
      candidates: [{ id: "d-1", name: "COVID 2022" }],
    };

    it("fails with map_unavailable when map access was revoked", async () => {
      const queuePendingBlock = vi.fn();
      readChatMapMock.mockResolvedValueOnce({ kind: "unavailable" });
      canEditWorkspaceDataPageMock.mockResolvedValue(true);

      const revoked = await confirmAgentDataPageCard({
        card: MAP_CARD,
        dataPage: MAP_CARD.candidates[0]!,
        identity: IDENTITY,
        editor: {
          activeDataPageId: "d-1",
          editorData: EDITOR_DATA,
          dispatch: { queuePendingBlock },
        },
      });

      expect(revoked).toEqual({ status: "failed", reason: "map_unavailable" });
      expect(queuePendingBlock).not.toHaveBeenCalled();
      expect(appendMock).not.toHaveBeenCalled();
      expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();
    });

    it("fails with network when map transport fails", async () => {
      const queuePendingBlock = vi.fn();
      readChatMapMock.mockResolvedValueOnce({ kind: "network_error" });
      canEditWorkspaceDataPageMock.mockResolvedValue(true);

      const network = await confirmAgentDataPageCard({
        card: MAP_CARD,
        dataPage: MAP_CARD.candidates[0]!,
        identity: IDENTITY,
        editor: {
          activeDataPageId: "d-1",
          editorData: EDITOR_DATA,
          dispatch: { queuePendingBlock },
        },
      });
      expect(network).toEqual({ status: "failed", reason: "network" });
      expect(queuePendingBlock).not.toHaveBeenCalled();
    });

    it("returns stale when the editor or identity changes during the access check", async () => {
      let current = true;
      const queuePendingBlock = vi.fn();
      readChatMapMock.mockImplementationOnce(async () => {
        current = false;
        return { kind: "ready", map: { id: M1, name: "Origins" } };
      });
      canEditWorkspaceDataPageMock.mockResolvedValueOnce(true);

      const status = await confirmAgentDataPageCard({
        card: MAP_CARD,
        dataPage: MAP_CARD.candidates[0]!,
        identity: IDENTITY,
        editor: {
          activeDataPageId: "d-1",
          editorData: EDITOR_DATA,
          dispatch: { queuePendingBlock },
        },
        isCurrent: () => {
          return current;
        },
      });

      expect(status).toEqual({ status: "failed", reason: "stale" });
      expect(queuePendingBlock).not.toHaveBeenCalled();
      expect(appendMock).not.toHaveBeenCalled();
      expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();
    });

    it("fails with unavailable when dashboard edit rights are lost before confirming", async () => {
      readChatMapMock.mockResolvedValueOnce({
        kind: "ready",
        map: { id: M1, name: "Origins" },
      });
      canEditWorkspaceDataPageMock.mockResolvedValueOnce(false);
      const queuePendingBlock = vi.fn();

      const status = await confirmAgentDataPageCard({
        card: MAP_CARD,
        dataPage: MAP_CARD.candidates[0]!,
        identity: IDENTITY,
        editor: {
          activeDataPageId: "d-1",
          editorData: EDITOR_DATA,
          dispatch: { queuePendingBlock },
        },
      });

      expect(status).toEqual({ status: "failed", reason: "unavailable" });
      expect(queuePendingBlock).not.toHaveBeenCalled();
      expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();
    });

    it("returns map_unavailable when a closed dashboard append cannot use the map", async () => {
      appendMock.mockResolvedValueOnce({ kind: "map_unavailable" });

      const failed = await confirmAgentDataPageCard({
        card: MAP_CARD,
        dataPage: MAP_CARD.candidates[0]!,
        identity: IDENTITY,
        editor: _closedEditor(),
      });
      expect(failed).toEqual({ status: "failed", reason: "map_unavailable" });
      expect(appendMock).toHaveBeenCalledWith(
        expect.objectContaining({ cardId: MAP_CARD.cardId }),
      );
      expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();
    });

    it("returns network when a later closed dashboard append fails", async () => {
      appendMock.mockResolvedValueOnce({ kind: "failed" });

      const network = await confirmAgentDataPageCard({
        card: MAP_CARD,
        dataPage: MAP_CARD.candidates[0]!,
        identity: IDENTITY,
        editor: _closedEditor(),
      });
      expect(network).toEqual({ status: "failed", reason: "network" });
    });

    it("queues a verified open-editor map after access checks pass", async () => {
      readChatMapMock.mockResolvedValue({
        kind: "ready",
        map: { id: M1, name: "Origins" },
      });
      canEditWorkspaceDataPageMock.mockResolvedValue(true);
      const queuePendingBlock = vi.fn();
      const confirmed = await confirmAgentDataPageCard({
        card: MAP_CARD,
        dataPage: MAP_CARD.candidates[0]!,
        identity: IDENTITY,
        editor: {
          activeDataPageId: "d-1",
          editorData: EDITOR_DATA,
          dispatch: { queuePendingBlock },
        },
      });
      expect(confirmed).toMatchObject({ status: "confirmed", isUnsaved: true });
      expect(queuePendingBlock).toHaveBeenCalledTimes(1);
      expect(AnalyticsClient.logEvent).toHaveBeenCalledTimes(1);
    });
  });
});
