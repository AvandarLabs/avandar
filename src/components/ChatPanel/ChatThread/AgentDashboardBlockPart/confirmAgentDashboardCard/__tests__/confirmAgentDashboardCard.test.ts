// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { useAgentDashboardCardStatus } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import { confirmAgentDashboardCard } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/confirmAgentDashboardCard/confirmAgentDashboardCard";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { renderHook } from "@/test-utils";
import type { DashboardEditorAppState } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";

const { appendMock, canEditWorkspaceDashboardMock, readChatMapMock } =
  vi.hoisted(() => {
    return {
      appendMock: vi.fn(),
      canEditWorkspaceDashboardMock: vi.fn(),
      readChatMapMock: vi.fn(),
    };
  });

vi.mock("@/clients/dashboards/AgentDashboards/AgentDashboards", () => {
  return {
    AgentDashboards: {
      appendBlockToDashboard: appendMock,
      canEditWorkspaceDashboard: canEditWorkspaceDashboardMock,
    },
  };
});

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
} as DashboardEditorAppState["editorData"];

const IDENTITY = { workspaceId: "ws-1", userId: "user-1", sessionId: "s-1" };
const CARD = {
  version: 1 as const,
  cardId: "card-1",
  block: { kind: "HeadingBlock", text: "Deaths" } as const,
  candidates: [{ id: "d-1", name: "COVID 2022" }],
};

function _statusOf(cardId: string) {
  return renderHook(() => {
    return useAgentDashboardCardStatus(IDENTITY, cardId);
  }).result.current;
}

function _closedEditor(): {
  activeDashboardId: undefined;
  editorData: undefined;
  dispatch: { queuePendingBlock: ReturnType<typeof vi.fn> };
} {
  return {
    activeDashboardId: undefined,
    editorData: undefined,
    dispatch: { queuePendingBlock: vi.fn() },
  };
}

afterEach(() => {
  window.localStorage.clear();
  vi.resetAllMocks();
});

describe("confirmAgentDashboardCard", () => {
  it("saves to the dashboard and records it confirmed", async () => {
    appendMock.mockResolvedValue({ kind: "saved" });

    await confirmAgentDashboardCard({
      card: CARD,
      dashboard: CARD.candidates[0]!,
      identity: IDENTITY,
      editor: _closedEditor(),
    });

    expect(appendMock).toHaveBeenCalledWith({
      workspaceId: "ws-1",
      dashboardId: "d-1",
      block: CARD.block,
    });
    expect(_statusOf("card-1")).toEqual({
      status: "confirmed",
      dashboardId: "d-1",
      dashboardName: "COVID 2022",
      isUnsaved: false,
      isReported: false,
    });
  });

  it("queues into the editor when the dashboard is open there now", async () => {
    const queuePendingBlock = vi.fn();

    await confirmAgentDashboardCard({
      card: CARD,
      dashboard: CARD.candidates[0]!,
      identity: IDENTITY,
      editor: {
        activeDashboardId: "d-1",
        editorData: EDITOR_DATA,
        dispatch: { queuePendingBlock },
      },
    });

    expect(appendMock).not.toHaveBeenCalled();
    expect(queuePendingBlock).toHaveBeenCalledWith(
      expect.objectContaining({ dashboardId: "d-1" }),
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

    await confirmAgentDashboardCard({
      card: CARD,
      dashboard: CARD.candidates[0]!,
      identity: IDENTITY,
      editor: _closedEditor(),
    });

    expect(_statusOf("card-1")).toEqual({
      status: "failed",
      reason,
    });
  });
  it("logs a block confirmed into the editor with the editor's count", async () => {
    await confirmAgentDashboardCard({
      card: CARD,
      dashboard: CARD.candidates[0]!,
      identity: IDENTITY,
      editor: {
        activeDashboardId: "d-1",
        editorData: EDITOR_DATA,
        dispatch: { queuePendingBlock: vi.fn() },
      },
    });

    expect(AnalyticsClient.logEvent).toHaveBeenCalledTimes(1);
    expect(AnalyticsClient.logEvent).toHaveBeenCalledWith({
      event: "dashboard.block_added_via_chat",
      workspaceId: "ws-1",
      app: "dashboards",
      payload: {
        blockKind: "HeadingBlock",
        dashboardId: "d-1",
        blockCountAfter: 3,
      },
    });
  });

  it("logs a saved block with no count", async () => {
    appendMock.mockResolvedValue({ kind: "saved" });

    await confirmAgentDashboardCard({
      card: CARD,
      dashboard: CARD.candidates[0]!,
      identity: IDENTITY,
      editor: _closedEditor(),
    });

    expect(AnalyticsClient.logEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: { blockKind: "HeadingBlock", dashboardId: "d-1" },
      }),
    );
  });

  it("logs nothing for a failed save", async () => {
    appendMock.mockResolvedValueOnce({ kind: "failed" });
    await confirmAgentDashboardCard({
      card: CARD,
      dashboard: CARD.candidates[0]!,
      identity: IDENTITY,
      editor: _closedEditor(),
    });
    expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();
  });

  it("logs once when Retry succeeds after a failed save", async () => {
    appendMock.mockResolvedValueOnce({ kind: "failed" });
    const confirm = () => {
      return confirmAgentDashboardCard({
        card: CARD,
        dashboard: CARD.candidates[0]!,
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
      canEditWorkspaceDashboardMock.mockResolvedValue(true);

      const revoked = await confirmAgentDashboardCard({
        card: MAP_CARD,
        dashboard: MAP_CARD.candidates[0]!,
        identity: IDENTITY,
        editor: {
          activeDashboardId: "d-1",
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
      canEditWorkspaceDashboardMock.mockResolvedValue(true);

      const network = await confirmAgentDashboardCard({
        card: MAP_CARD,
        dashboard: MAP_CARD.candidates[0]!,
        identity: IDENTITY,
        editor: {
          activeDashboardId: "d-1",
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
      canEditWorkspaceDashboardMock.mockResolvedValueOnce(true);

      const status = await confirmAgentDashboardCard({
        card: MAP_CARD,
        dashboard: MAP_CARD.candidates[0]!,
        identity: IDENTITY,
        editor: {
          activeDashboardId: "d-1",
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
      canEditWorkspaceDashboardMock.mockResolvedValueOnce(false);
      const queuePendingBlock = vi.fn();

      const status = await confirmAgentDashboardCard({
        card: MAP_CARD,
        dashboard: MAP_CARD.candidates[0]!,
        identity: IDENTITY,
        editor: {
          activeDashboardId: "d-1",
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

      const failed = await confirmAgentDashboardCard({
        card: MAP_CARD,
        dashboard: MAP_CARD.candidates[0]!,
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

      const network = await confirmAgentDashboardCard({
        card: MAP_CARD,
        dashboard: MAP_CARD.candidates[0]!,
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
      canEditWorkspaceDashboardMock.mockResolvedValue(true);
      const queuePendingBlock = vi.fn();
      const confirmed = await confirmAgentDashboardCard({
        card: MAP_CARD,
        dashboard: MAP_CARD.candidates[0]!,
        identity: IDENTITY,
        editor: {
          activeDashboardId: "d-1",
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
