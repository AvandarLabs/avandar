/**
 * Integration tests for hosted dashboard rename and block placement through
 * tool config, turn suffix, OpenRouter parsing, and `runChatTurn`.
 */
import { Model } from "@avandar/models";
import { ChatTurnAnalyticsPayloads } from "@sbfn/chat/PostChatMessages/analytics/ChatTurnAnalyticsPayloads/ChatTurnAnalyticsPayloads.ts";
import { parseOpenRouterResponse } from "@sbfn/chat/PostChatMessages/parsing/parseOpenRouterResponse.ts";
import { makeChatToolConfigFromOptions } from "@sbfn/chat/PostChatMessages/prompt/makeChatToolConfigFromOptions.ts";
import { makeChatTurnSuffixFromOptions } from "@sbfn/chat/PostChatMessages/prompt/makeChatTurnSuffixFromOptions.ts";
import { runChatTurn } from "@sbfn/chat/PostChatMessages/runChatTurn/runChatTurn.ts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DashboardInventorySchema } from "$/agent/dashboardBlocks/DashboardInventory.ts";
import { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext.ts";

const DASHBOARD_ID = "11111111-1111-4111-8111-111111111111";

const { sendOpenRouterRequestMock } = vi.hoisted(() => {
  return { sendOpenRouterRequestMock: vi.fn() };
});

vi.mock(
  "@sbfn/chat/PostChatMessages/openRouter/sendOpenRouterRequest.ts",
  () => {
    return {
      sendOpenRouterRequest: sendOpenRouterRequestMock,
    };
  },
);

describe("hostedDashboardEdit integration", () => {
  beforeEach(() => {
    sendOpenRouterRequestMock.mockReset();
  });

  it("offers renameDashboard only for dashboards with an editor dashboardId", () => {
    const editorTools = makeChatToolConfigFromOptions({
      clarificationCapReached: false,
      app: "dashboards",
      dashboardId: DASHBOARD_ID,
    }).tools as Array<{ function: { name: string } }>;
    const explorerTools = makeChatToolConfigFromOptions({
      clarificationCapReached: false,
      app: "data-explorer",
    }).tools as Array<{ function: { name: string } }>;
    const listTools = makeChatToolConfigFromOptions({
      clarificationCapReached: false,
      app: "dashboards",
    }).tools as Array<{ function: { name: string } }>;

    expect(
      editorTools.map((tool) => {
        return tool.function.name;
      }),
    ).toContain("renameDashboard");
    expect(
      explorerTools.map((tool) => {
        return tool.function.name;
      }),
    ).not.toContain("renameDashboard");
    expect(
      listTools.map((tool) => {
        return tool.function.name;
      }),
    ).not.toContain("renameDashboard");
  });

  it("accepts a tool-only rename in one attempt without escalating", async () => {
    sendOpenRouterRequestMock.mockResolvedValueOnce({
      message: {
        tool_calls: [
          {
            function: {
              name: "renameDashboard",
              arguments: JSON.stringify({ title: "Applications" }),
            },
          },
        ],
      },
      text: "",
      usage: { promptTokens: 10, completionTokens: 5, costUsd: 0 },
    });

    const turn = await runChatTurn({
      messages: [
        Model.make("ChatClientMessage", {
          role: "user",
          content: "Call it Applications",
        }),
      ],
      context: ChatPageContext.createDashboardsViewContext({
        dashboardId: DASHBOARD_ID,
      }),
      model: "test-model",
      retryContext: undefined,
      schema: {
        datasets: [],
        columns: [],
        concepts: [],
        conceptAttributes: [],
        conceptStatuses: [],
      },
      apiKey: "test-key",
      referer: "http://localhost",
    });

    expect(turn).toMatchObject({
      attemptCount: 1,
      result: { dashboardRename: { title: "Applications" } },
    });
    const analytics = ChatTurnAnalyticsPayloads.fromCompletedTurn({
      modelId: "test-model",
      latencyMs: 50,
      attemptCount: turn.attemptCount,
      promptChars: 20,
      schemaDatasetCount: 0,
      assistantText: turn.result.assistantText,
      parsed: turn.parsed,
    });
    expect(analytics.outcome).toBe("text");
    expect(JSON.stringify(analytics)).not.toMatch(/Applications|SECRET/);
  });

  it("ignores a forged renameDashboard call on the dashboard list route", () => {
    const listResult = parseOpenRouterResponse({
      message: {
        tool_calls: [
          {
            function: {
              name: "renameDashboard",
              arguments: JSON.stringify({ title: "Forged" }),
            },
          },
        ],
      },
      attemptText: "Renamed!",
      lastUserPrompt: "Call it Forged",
      priorClarifications: 0,
      columns: [],
      app: "dashboards",
      dashboardId: undefined,
    });

    expect(listResult.dashboardRename).toBeUndefined();
    expect(listResult.text).toBe("");
  });

  it("drops misleading prose on forged list addDashboardBlock and mixed primary+dashboard calls", () => {
    const forgedBlock = parseOpenRouterResponse({
      message: {
        tool_calls: [
          {
            function: {
              name: "addDashboardBlock",
              arguments: JSON.stringify({
                kind: "HeadingBlock",
                text: "Forged",
              }),
            },
          },
        ],
      },
      attemptText: "Added the heading to your dashboard!",
      lastUserPrompt: "Add heading",
      priorClarifications: 0,
      columns: [],
      app: "dashboards",
      dashboardId: undefined,
    });
    expect(forgedBlock.dashboardBlock).toBeUndefined();
    expect(forgedBlock.text).toBe("");

    const mixedPrimary = parseOpenRouterResponse({
      message: {
        tool_calls: [
          {
            function: {
              name: "generateSql",
              arguments: JSON.stringify({
                sql: 'SELECT 1 AS "n"',
                summary: "Query result",
              }),
            },
          },
          {
            function: {
              name: "renameDashboard",
              arguments: JSON.stringify({ title: "Forged" }),
            },
          },
        ],
      },
      attemptText: "Renamed the dashboard and ran SQL.",
      lastUserPrompt: "Count rows",
      priorClarifications: 0,
      columns: [],
      app: "dashboards",
      dashboardId: DASHBOARD_ID,
    });
    expect(mixedPrimary.generatedSql?.sql).toBe('SELECT 1 AS "n"');
    expect(mixedPrimary.dashboardRename).toBeUndefined();
    expect(mixedPrimary.text).toBe("");
  });

  it("advertises position and distinguishes section headings from dashboard rename in transmitted tools and prompt", async () => {
    sendOpenRouterRequestMock.mockResolvedValueOnce({
      message: {
        tool_calls: [
          {
            function: {
              name: "addDashboardBlock",
              arguments: JSON.stringify({
                kind: "HeadingBlock",
                text: "Resumen",
                position: "top",
              }),
            },
          },
        ],
      },
      text: "",
      usage: { promptTokens: 10, completionTokens: 5, costUsd: 0 },
    });

    const turn = await runChatTurn({
      messages: [
        Model.make("ChatClientMessage", {
          role: "user",
          content: "Pon un encabezado arriba",
        }),
      ],
      context: ChatPageContext.createDashboardsViewContext({
        dashboardId: DASHBOARD_ID,
      }),
      model: "test-model",
      retryContext: undefined,
      schema: {
        datasets: [],
        columns: [],
        concepts: [],
        conceptAttributes: [],
        conceptStatuses: [],
      },
      apiKey: "test-key",
      referer: "http://localhost",
    });

    const callArg = sendOpenRouterRequestMock.mock.calls[0]?.[0] as {
      requestBody?: Record<string, unknown>;
      body?: Record<string, unknown>;
    };
    const sentBody = (callArg?.requestBody ?? callArg?.body) as {
      messages: Array<{ role: string; content: string }>;
      tools: Array<{
        function: {
          name: string;
          description: string;
          parameters: { properties: { kind?: { description: string } } };
        };
      }>;
    };
    const addTool = sentBody.tools.find((t) => {
      return t.function.name === "addDashboardBlock";
    });
    const kindDescription =
      addTool?.function.parameters.properties.kind?.description ?? "";
    expect(addTool?.function.description).not.toMatch(/^Append\b/);
    expect(addTool?.function.description).toMatch(
      /top, bottom, or before\/after/,
    );
    expect(kindDescription).not.toContain("Use HeadingBlock for titles");
    expect(kindDescription).toContain("renameDashboard");
    const systemText = sentBody.messages[0]?.content ?? "";
    expect(systemText).toContain("Call it Applications");
    expect(systemText).toContain("Ponle de titulo");
    // Tool-only block insert leaves assistantText empty for client i18n.
    expect(turn.result.assistantText).toBe("");
  });

  it("rejects conflicting dashboard calls in the same turn", () => {
    const conflicting = parseOpenRouterResponse({
      message: {
        tool_calls: [
          {
            function: {
              name: "renameDashboard",
              arguments: JSON.stringify({ title: "Applications" }),
            },
          },
          {
            function: {
              name: "addDashboardBlock",
              arguments: JSON.stringify({ kind: "DividerBlock" }),
            },
          },
        ],
      },
      attemptText: "",
      lastUserPrompt: "Rename and add divider",
      priorClarifications: 0,
      columns: [],
      app: "dashboards",
      dashboardId: DASHBOARD_ID,
    });

    expect(conflicting.dashboardRename).toBeUndefined();
    expect(conflicting.dashboardBlock).toBeUndefined();
    expect(conflicting.dashboardEditRejected).toEqual({
      kind: "rename",
      reason: "invalid",
    });
  });

  it("emits bounded structural inventory in the volatile turn suffix", () => {
    const suffix = makeChatTurnSuffixFromOptions({
      context: ChatPageContext.createDashboardsViewContext({
        dashboardId: DASHBOARD_ID,
        dashboardInventory: {
          items: [
            {
              id: "b1",
              ordinal: 1,
              kind: "heading",
              label: "heading",
              match: { start: 16, end: 24 },
            },
          ],
          omitted: 2,
        },
      }),
      lastUserPrompt: "Add note after Expenses",
    });

    expect(suffix).toContain("b1");
    expect(suffix).toContain("heading");
    expect(suffix).toContain("omitted: 2");
  });

  it("rejects untrusted inventory payloads with extra fields", () => {
    const injected = DashboardInventorySchema.safeParse({
      items: [
        {
          id: "b1",
          ordinal: 1,
          kind: "heading",
          label: "heading",
          secretText: "INJECTED",
        },
      ],
      omitted: 0,
    });
    expect(injected.success).toBe(false);
  });
});
