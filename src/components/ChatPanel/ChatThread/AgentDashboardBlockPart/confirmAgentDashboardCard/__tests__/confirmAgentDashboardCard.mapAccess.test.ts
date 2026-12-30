// @vitest-environment happy-dom
/** Tests the access checks a Map card repeats when the user confirms it. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { confirmAgentDashboardCard } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/confirmAgentDashboardCard/confirmAgentDashboardCard";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import type { DashboardEditorAppState } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";

const { saveEditMock, canEditWorkspaceDashboardMock, readChatMapMock } =
  vi.hoisted(() => {
    return {
      saveEditMock: vi.fn(),
      canEditWorkspaceDashboardMock: vi.fn(),
      readChatMapMock: vi.fn(),
    };
  });

vi.mock("@/clients/dashboards/AgentDashboards/AgentDashboards", () => {
  return {
    AgentDashboards: {
      saveDashboardEdit: saveEditMock,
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

describe("confirmAgentDashboardCard Map card rechecks", () => {
  const M1 = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
  const MAP_CARD = {
    version: 2 as const,
    cardId: "card-map",
    proposal: {
      kind: "insert" as const,
      block: { kind: "Map", mapId: M1 } as const,
      placement: { edge: "top" as const, fallback: false },
    },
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
    expect(saveEditMock).not.toHaveBeenCalled();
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
    expect(saveEditMock).not.toHaveBeenCalled();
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

  it("returns map_unavailable when a closed dashboard save cannot use the map", async () => {
    saveEditMock.mockResolvedValueOnce({ kind: "map_unavailable" });

    const failed = await confirmAgentDashboardCard({
      card: MAP_CARD,
      dashboard: MAP_CARD.candidates[0]!,
      identity: IDENTITY,
      editor: _closedEditor(),
    });
    expect(failed).toEqual({ status: "failed", reason: "map_unavailable" });
    expect(saveEditMock).toHaveBeenCalledWith(
      expect.objectContaining({
        edit: {
          kind: "insert",
          item: expect.objectContaining({
            props: expect.objectContaining({ id: "Map-card-card-map" }),
          }),
          placement: { edge: "top", fallback: false },
        },
      }),
    );
    expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();
  });

  it("returns network when a later closed dashboard save fails", async () => {
    saveEditMock.mockResolvedValueOnce({ kind: "failed" });

    const network = await confirmAgentDashboardCard({
      card: MAP_CARD,
      dashboard: MAP_CARD.candidates[0]!,
      identity: IDENTITY,
      editor: _closedEditor(),
    });
    expect(network).toEqual({ status: "failed", reason: "network" });
  });

  it("checks map access when the dashboard opened during a closed save", async () => {
    saveEditMock.mockResolvedValueOnce({ kind: "editor" });
    readChatMapMock.mockResolvedValueOnce({ kind: "unavailable" });
    canEditWorkspaceDashboardMock.mockResolvedValueOnce(true);
    const queuePendingBlock = vi.fn();

    const status = await confirmAgentDashboardCard({
      card: MAP_CARD,
      dashboard: MAP_CARD.candidates[0]!,
      identity: IDENTITY,
      editor: {
        ..._closedEditor(),
        getLiveEditorState: () => {
          return {
            activeDashboardId: saveEditMock.mock.calls.length
              ? "d-1"
              : undefined,
            editorData: EDITOR_DATA,
          };
        },
        dispatch: { queuePendingBlock },
      },
    });

    expect(status).toEqual({ status: "failed", reason: "map_unavailable" });
    expect(queuePendingBlock).not.toHaveBeenCalled();
  });

  it("queues a verified open-editor map after access checks pass", async () => {
    readChatMapMock.mockResolvedValue({
      kind: "ready",
      map: { id: M1, name: "Origins" },
    });
    canEditWorkspaceDashboardMock.mockResolvedValue(true);
    const queuePendingEdit = vi.fn();
    const confirmed = await confirmAgentDashboardCard({
      card: MAP_CARD,
      dashboard: MAP_CARD.candidates[0]!,
      identity: IDENTITY,
      editor: {
        activeDashboardId: "d-1",
        editorData: EDITOR_DATA,
        dispatch: { queuePendingBlock: vi.fn(), queuePendingEdit },
      },
    });
    expect(confirmed).toMatchObject({ status: "confirmed", isUnsaved: true });
    expect(queuePendingEdit).toHaveBeenCalledTimes(1);
    expect(queuePendingEdit.mock.calls[0]?.[0].edit).toMatchObject({
      item: { type: "Map", props: { id: "Map-card-card-map", mapId: M1 } },
      placement: { edge: "top" },
    });
    expect(AnalyticsClient.logEvent).toHaveBeenCalledTimes(1);
  });
});
