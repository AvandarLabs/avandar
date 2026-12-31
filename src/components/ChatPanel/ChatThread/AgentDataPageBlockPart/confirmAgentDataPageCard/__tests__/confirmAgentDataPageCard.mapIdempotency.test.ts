// @vitest-environment happy-dom
/** Tests shared Map card identity and nested editor lookup on confirm. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { confirmAgentDataPageCard } from "@/components/ChatPanel/ChatThread/AgentDataPageBlockPart/confirmAgentDataPageCard/confirmAgentDataPageCard";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { DataPageEditorAppState } from "@/views/DataPagesApp/DataPageEditorStateManager/DataPageEditorStateManager";

const { appendMock, canEditWorkspaceDataPageMock, readChatMapMock } =
  vi.hoisted(() => {
    return {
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
  block: { kind: "Map", mapId: M1 } as const,
  candidates: [{ id: "d-1", name: "Ops" }],
};

function _editorData(
  data: Record<string, unknown>,
): DataPageEditorAppState["editorData"] {
  return data as DataPageEditorAppState["editorData"];
}

afterEach(() => {
  window.localStorage.clear();
  vi.resetAllMocks();
});

describe("confirmAgentDataPageCard shared Map card identity", () => {
  it("uses the shared Map-card-<cardId> block ID for open-editor confirmations and allows distinct cards", async () => {
    readChatMapMock.mockResolvedValue({
      kind: "ready",
      map: { id: M1, name: "Origins" },
    });
    canEditWorkspaceDataPageMock.mockResolvedValue(true);
    const queuePendingBlock = vi.fn();

    await confirmAgentDataPageCard({
      card: MAP_CARD,
      dataPage: MAP_CARD.candidates[0]!,
      identity: IDENTITY,
      editor: {
        activeDataPageId: "d-1",
        editorData: _editorData({ content: [] }),
        dispatch: { queuePendingBlock },
      },
    });
    await confirmAgentDataPageCard({
      card: { ...MAP_CARD, cardId: "card-map-2" },
      dataPage: MAP_CARD.candidates[0]!,
      identity: IDENTITY,
      editor: {
        activeDataPageId: "d-1",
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
    canEditWorkspaceDataPageMock.mockResolvedValueOnce(true);

    const status = await confirmAgentDataPageCard({
      card: MAP_CARD,
      dataPage: MAP_CARD.candidates[0]!,
      identity: IDENTITY,
      editor: {
        activeDataPageId: "d-1",
        editorData: _editorData({ content: [] }),
        getLiveEditorState: () => {
          return {
            activeDataPageId: "d-1",
            editorData: liveEditorData,
            hasUnsavedChanges: false,
          };
        },
        dispatch: { queuePendingBlock },
      },
    });

    expect(queuePendingBlock).not.toHaveBeenCalled();
    expect(status).toEqual({
      status: "confirmed",
      dataPageId: "d-1",
      dataPageName: "Ops",
      isUnsaved: false,
      isReported: false,
    });
    expect(AnalyticsClient.logEvent).not.toHaveBeenCalled();
  });

  it("rejects nested block ID collisions in live editor data without dispatching or reporting saved", async () => {
    readChatMapMock.mockResolvedValueOnce({
      kind: "ready",
      map: { id: M1, name: "Origins" },
    });
    canEditWorkspaceDataPageMock.mockResolvedValueOnce(true);
    const queuePendingBlock = vi.fn();

    const status = await confirmAgentDataPageCard({
      card: MAP_CARD,
      dataPage: MAP_CARD.candidates[0]!,
      identity: IDENTITY,
      editor: {
        activeDataPageId: "d-1",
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
