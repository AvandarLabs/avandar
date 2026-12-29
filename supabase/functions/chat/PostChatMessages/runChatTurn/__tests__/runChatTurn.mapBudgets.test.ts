/** Tests hosted runChatTurn link-budget decoupling for large workspaces. */
import { Model } from "@avandar/models";
import { OpenRouterUsage } from "@sbfn/chat/PostChatMessages/openRouter/OpenRouterUsage.ts";
import { runChatTurn } from "@sbfn/chat/PostChatMessages/runChatTurn/runChatTurn.ts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DashboardMaps } from "$/agent/dashboardMaps/DashboardMaps/DashboardMaps.ts";
import type { WorkspaceChatSchema } from "@sbfn/chat/PostChatMessages/schema/fetchWorkspaceSchema.ts";

const { sendOpenRouterRequestMock } = vi.hoisted(() => {
  return { sendOpenRouterRequestMock: vi.fn() };
});

vi.mock(
  "@sbfn/chat/PostChatMessages/openRouter/sendOpenRouterRequest.ts",
  () => {
    return { sendOpenRouterRequest: sendOpenRouterRequestMock };
  },
);

const ORIGINS_MAP_ID = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb";

function _makeDatasets(numDatasets: number) {
  return Array.from({ length: numDatasets }, (_, index) => {
    return {
      id: `aaaaaaaa-1111-4111-8111-${String(index).padStart(12, "0")}`,
      name: `Dataset ${index}`,
    };
  });
}

function _mapResponse() {
  return {
    message: {
      content: "",
      tool_calls: [
        {
          function: {
            name: "addDashboardBlock",
            arguments: JSON.stringify({ kind: "Map", mapId: ORIGINS_MAP_ID }),
          },
        },
      ],
    },
    text: "",
    usage: OpenRouterUsage.empty,
  };
}

describe("runChatTurn map link-budget decoupling", () => {
  beforeEach(() => {
    sendOpenRouterRequestMock.mockReset();
  });

  it("keeps the saved map prompt available and server allowlist active when 135 dataset links overflow", async () => {
    const datasets = _makeDatasets(135);
    const schema: WorkspaceChatSchema = {
      datasets,
      columns: [],
      concepts: [],
      conceptAttributes: [],
      conceptStatuses: [],
    };
    const dashboardMaps = DashboardMaps.makeContextFromRows({
      rows: [
        {
          id: ORIGINS_MAP_ID,
          name: "Origins",
          layers: [
            {
              source: {
                dataSource: { __type: "Dataset", id: datasets[0]!.id },
              },
            },
          ],
        },
      ],
      datasets,
      workspaceSlug: "acme",
    });
    sendOpenRouterRequestMock.mockResolvedValueOnce(_mapResponse());

    const turn = await runChatTurn({
      messages: [
        Model.make("ChatClientMessage", {
          role: "user",
          content: "Add Origins to this dashboard",
        }),
      ],
      context: Model.make("ChatPageContext", {
        app: "dashboards",
        dashboardId: "cccccccc-3333-4333-8333-cccccccccccc",
      }),
      model: "openai/gpt-4o-mini",
      retryContext: undefined,
      schema,
      apiKey: "test-key",
      referer: "http://localhost",
      dashboardMaps,
    });

    const body = sendOpenRouterRequestMock.mock.calls[0]?.[0]?.requestBody;
    const systemPrompt = body.messages[0]?.content ?? "";

    expect(systemPrompt).toContain('"status":"available"');
    expect(systemPrompt).toContain(ORIGINS_MAP_ID);
    expect(systemPrompt).toContain('"links":[]');
    expect(turn.result.dashboardBlock).toEqual({
      kind: "Map",
      mapId: ORIGINS_MAP_ID,
    });
    expect(turn.result.mapUnavailable).toBeUndefined();
  });
});
