/**
 * Which language a hosted turn asks the model for, and which of the server's
 * own English sentences it names for the browser to translate. Mocks only
 * `sendOpenRouterRequest`, so prompt building and parsing run together.
 */
import { Model } from "@avandar/models";
import { OpenRouterUsage } from "@sbfn/chat/PostChatMessages/openRouter/OpenRouterUsage.ts";
import { runChatTurn } from "@sbfn/chat/PostChatMessages/runChatTurn/runChatTurn.ts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DashboardMapContext } from "$/agent/dashboardMaps/DashboardMaps/DashboardMaps.ts";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext.ts";

type ToolCallStub = { function: { name: string; arguments: string } };

type OpenRouterReply = {
  message: { content: string; tool_calls?: ToolCallStub[] };
  text: string;
  usage: typeof OpenRouterUsage.empty;
};

const { sendOpenRouterRequestMock } = vi.hoisted(() => {
  return {
    sendOpenRouterRequestMock:
      vi.fn<
        (options: {
          requestBody: { messages: Array<{ role: string; content: string }> };
        }) => Promise<OpenRouterReply>
      >(),
  };
});

vi.mock(
  "@sbfn/chat/PostChatMessages/openRouter/sendOpenRouterRequest.ts",
  () => {
    return { sendOpenRouterRequest: sendOpenRouterRequestMock };
  },
);

const DATASET_ID = "11111111-1111-4111-8111-111111111111";
const COLUMN_ID = "22222222-2222-4222-8222-222222222222";
const DATA_EXPLORER = Model.make("ChatPageContext", { app: "data-explorer" });
const CASE_MANAGER = Model.make("ChatPageContext", { app: "case-manager" });

function _mockReply(options: { text?: string; toolCall?: ToolCallStub }): void {
  const text = options.text ?? "";
  sendOpenRouterRequestMock.mockResolvedValue({
    message: {
      content: text,
      ...(options.toolCall ? { tool_calls: [options.toolCall] } : {}),
    },
    text,
    usage: OpenRouterUsage.empty,
  });
}

async function _runSpanishTurn(options: {
  context: ChatPageContext.T;
  appLocale?: string;
  dashboardMaps?: DashboardMapContext;
}) {
  return await runChatTurn({
    messages: [
      Model.make("ChatClientMessage", {
        role: "user",
        content: "¿Cuántos casos hay por barrio?",
      }),
    ],
    context: options.context,
    appLocale: options.appLocale,
    dashboardMaps: options.dashboardMaps,
    model: "test-model",
    retryContext: undefined,
    schema: {
      datasets: [{ id: DATASET_ID, name: "Voluntarios" }],
      columns: [
        {
          id: COLUMN_ID,
          dataset_id: DATASET_ID,
          name: "nombre",
          data_type: "varchar",
        },
      ],
      concepts: [],
      conceptAttributes: [],
      conceptStatuses: [],
    },
    apiKey: "test-key",
    referer: "https://example.test",
  });
}

function _getSystemPrompt(): string {
  const [request] = sendOpenRouterRequestMock.mock.calls[0]!;
  return request.requestBody.messages[0]!.content;
}

beforeEach(() => {
  sendOpenRouterRequestMock.mockReset();
});

describe("runChatTurn language", () => {
  it("asks the unified chat to follow the user's last typed message", async () => {
    _mockReply({ text: "Hay 12 casos." });

    const { result } = await _runSpanishTurn({ context: DATA_EXPLORER });

    expect(_getSystemPrompt()).toContain(
      "Write in the language of the last message the user typed.",
    );
    expect(result.assistantText).toBe("Hay 12 casos.");
    expect(result.fixedReply).toBeUndefined();
  });

  it("asks the case type wizard to open in the app's language", async () => {
    _mockReply({ text: "¿Qué tipo de caso te gustaría crear?" });

    await _runSpanishTurn({ context: CASE_MANAGER, appLocale: "es" });

    expect(_getSystemPrompt()).toContain(
      "Until the user types a message, write in Spanish.",
    );
  });

  it.each([
    ["query_not_generated", DATA_EXPLORER, undefined],
    ["case_types_not_created", CASE_MANAGER, undefined],
    [
      "case_type_draft_ready",
      CASE_MANAGER,
      {
        function: {
          name: "proposeCaseType",
          arguments: JSON.stringify({
            name: "Voluntario",
            sourceDatasets: [
              { datasetId: DATASET_ID, primaryKeyColumnId: COLUMN_ID },
            ],
            attributes: [
              { datasetId: DATASET_ID, columnId: COLUMN_ID, name: "Nombre" },
            ],
            manualEntryAttributes: [],
          }),
        },
      },
    ],
  ])("names its own sentence as %s", async (fixedReply, context, toolCall) => {
    _mockReply({ toolCall });

    const { result } = await _runSpanishTurn({ context });

    expect(result.fixedReply).toBe(fixedReply);
    expect(result.assistantText).not.toBe("");
  });

  it("names no sentence for a clarification", async () => {
    _mockReply({
      toolCall: {
        function: {
          name: "clarify",
          arguments: JSON.stringify({
            question: "¿Qué periodo quieres ver?",
            responseShape: { kind: "free_text" },
          }),
        },
      },
    });

    const { result } = await _runSpanishTurn({ context: DATA_EXPLORER });

    expect(result.clarification).toBeDefined();
    expect(result.fixedReply).toBeUndefined();
  });

  it("names the legacy map fallback as map_not_added without dashboardMaps", async () => {
    _mockReply({
      toolCall: {
        function: {
          name: "addDashboardBlock",
          arguments: JSON.stringify({ kind: "Map", mapId: DATASET_ID }),
        },
      },
    });

    const { result } = await _runSpanishTurn({ context: DATA_EXPLORER });

    expect(result.fixedReply).toBe("map_not_added");
    expect(result.assistantText).toBe(
      "I could not add a map to your dashboard.",
    );
    expect(result.mapUnavailable).toBeUndefined();
  });

  it("leaves fixedReply undefined when dashboardMaps is enabled and a map is unavailable", async () => {
    _mockReply({
      toolCall: {
        function: {
          name: "addDashboardBlock",
          arguments: JSON.stringify({ kind: "Map", mapId: DATASET_ID }),
        },
      },
    });

    const { result } = await _runSpanishTurn({
      context: DATA_EXPLORER,
      dashboardMaps: { status: "available", maps: [], links: [] },
    });

    expect(result.mapUnavailable).toBe(true);
    expect(result.fixedReply).toBeUndefined();
    expect(result.assistantText).toBe("");
  });
});
