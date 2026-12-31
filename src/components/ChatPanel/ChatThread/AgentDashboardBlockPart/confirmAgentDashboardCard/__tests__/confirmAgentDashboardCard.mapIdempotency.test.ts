// @vitest-environment happy-dom
/** Tests shared Map card identity and nested editor lookup on confirm. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { confirmAgentDashboardCard } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/confirmAgentDashboardCard/confirmAgentDashboardCard";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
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

const IDENTITY = { workspaceId: "ws-1", userId: "user-1", sessionId: "s-1" };
const M1 = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa" as AvaMap.Id;
const M2 = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb" as AvaMap.Id;
const MAP_CARD = {
  version: 1 as const,
  cardId: "card-map-1",
  proposal: {
    kind: "insert" as const,
    block: { kind: "Map", mapId: M1 } as const,
    placement: { edge: "bottom" as const, fallback: false },
  },
  candidates: [{ id: "d-1", name: "Ops" }],
};

function _editorData(
  data: Record<string, unknown>,
): DashboardEditorAppState["editorData"] {
  return data as DashboardEditorAppState["editorData"];
}

afterEach(() => {
  window.localStorage.clear();
  vi.resetAllMocks();
});

describe("confirmAgentDashboardCard shared Map card identity", () => {
  it("uses the shared Map-card-<cardId> block ID for open-editor confirmations and allows distinct cards", async () => {
    readChatMapMock.mockResolvedValue({
      kind: "ready",
      map: { id: M1, name: "Origins" },
    });
    canEditWorkspaceDashboardMock.mockResolvedValue(true);
    const queuePendingBlock = vi.fn();

    await confirmAgentDashboardCard({
      card: MAP_CARD,
      dashboard: MAP_CARD.candidates[0]!,
      identity: IDENTITY,
      editor: {
        activeDashboardId: "d-1",
        editorData: _editorData({ content: [] }),
        dispatch: { queuePendingBlock },
      },
    });
    await confirmAgentDashboardCard({
      card: { ...MAP_CARD, cardId: "card-map-2" },
      dashboard: MAP_CARD.candidates[0]!,
      identity: IDENTITY,
      editor: {
        activeDashboardId: "d-1",
        editorData: _editorData({
          content: [
            { type: "Map", props: { id: "Map-card-card-map-1", mapId: M1 } },
          ],
        }),
        dispatch: { queuePendingBlock },
      },
    });

    expect(queuePendingBlock).toHaveBeenCalledTimes(2);
    expect(queuePendingBlock.mock.calls[0]![0].block.props.id).toBe(
      "Map-card-card-map-1",
    );
    expect(queuePendingBlock.mock.calls[1]![0].block.props.id).toBe(
      "Map-card-card-map-2",
    );
  });

  it("skips a second dispatch when live nested editor data already contains the committed map", async () => {
    const queuePendingBlock = vi.fn();
    let liveEditorData = _editorData({ content: [] });
    readChatMapMock.mockImplementationOnce(async () => {
      liveEditorData = _editorData({
        content: [
          {
            type: "Card",
            props: {
              id: "card-container",
              title: "Maps",
              content: [
                {
                  type: "Map",
                  props: { id: "Map-card-card-map-1", mapId: M1 },
                },
              ],
            },
          },
        ],
      });
      return { kind: "ready", map: { id: M1, name: "Origins" } };
    });
    canEditWorkspaceDashboardMock.mockResolvedValueOnce(true);

    const status = await confirmAgentDashboardCard({
      card: MAP_CARD,
      dashboard: MAP_CARD.candidates[0]!,
      identity: IDENTITY,
      editor: {
        activeDashboardId: "d-1",
        editorData: _editorData({ content: [] }),
        getLiveEditorState: () => {
          return {
            activeDashboardId: "d-1",
            editorData: liveEditorData,
            isDirty: false,
          };
        },
        dispatch: { queuePendingBlock },
      },
    });

    expect(queuePendingBlock).not.toHaveBeenCalled();
    expect(status).toEqual({
      status: "confirmed",
      dashboardId: "d-1",
      dashboardName: "Ops",
      isUnsaved: false,
      isReported: false,
      unchanged: true,
    });
    expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();
  });

  it("rejects nested block ID collisions in live editor data without dispatching or reporting saved", async () => {
    readChatMapMock.mockResolvedValueOnce({
      kind: "ready",
      map: { id: M1, name: "Origins" },
    });
    canEditWorkspaceDashboardMock.mockResolvedValueOnce(true);
    const queuePendingBlock = vi.fn();

    const status = await confirmAgentDashboardCard({
      card: MAP_CARD,
      dashboard: MAP_CARD.candidates[0]!,
      identity: IDENTITY,
      editor: {
        activeDashboardId: "d-1",
        editorData: _editorData({
          content: [],
          zones: {
            "section-1:content": [
              { type: "Map", props: { id: "Map-card-card-map-1", mapId: M2 } },
            ],
          },
        }),
        dispatch: { queuePendingBlock },
      },
    });

    expect(status).toEqual({ status: "failed", reason: "unavailable" });
    expect(queuePendingBlock).not.toHaveBeenCalled();
    expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();
  });
});
