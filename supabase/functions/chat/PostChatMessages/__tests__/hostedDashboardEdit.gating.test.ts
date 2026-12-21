import { Model } from "@avandar/models";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OpenRouterUsage } from "@sbfn/chat/PostChatMessages/openRouter/OpenRouterUsage.ts";
import { parseOpenRouterResponse } from "@sbfn/chat/PostChatMessages/parsing/parseOpenRouterResponse.ts";
import { makeChatToolConfigFromOptions } from "@sbfn/chat/PostChatMessages/prompt/makeChatToolConfigFromOptions.ts";
import { runChatTurn } from "@sbfn/chat/PostChatMessages/runChatTurn/runChatTurn.ts";

const sendOpenRouterRequestMock = vi.fn();

vi.mock(
  "@sbfn/chat/PostChatMessages/openRouter/sendOpenRouterRequest.ts",
  () => {
    return {
      sendOpenRouterRequest: (...args: unknown[]) => {
        return sendOpenRouterRequestMock(...args);
      },
    };
  },
);

const DASHBOARD_ID = "11111111-1111-4111-8111-111111111111";
const EMPTY_SCHEMA = {
  datasets: [],
  columns: [],
  concepts: [],
  conceptAttributes: [],
  conceptStatuses: [],
};

describe("hosted dashboard edit gating and typed rejections", () => {
  beforeEach(() => {
    sendOpenRouterRequestMock.mockReset();
  });

  it("omits addDashboardBlock on data-sources and returns typed unavailable rejection on forged call", async () => {
    const dsTools = makeChatToolConfigFromOptions({
      clarificationCapReached: false,
      app: "data-sources",
    }).tools as Array<{ function: { name: string } }>;
    expect(
      dsTools.map((tool) => {
        return tool.function.name;
      }),
    ).not.toContain("addDashboardBlock");

    sendOpenRouterRequestMock.mockResolvedValueOnce({
      text: "",
      message: {
        tool_calls: [
          {
            function: {
              name: "addDashboardBlock",
              arguments: JSON.stringify({ kind: "DividerBlock" }),
            },
          },
        ],
      },
      usage: OpenRouterUsage.empty,
    });
    const forgedTurn = await runChatTurn({
      messages: [
        Model.make("ChatClientMessage", {
          role: "user",
          content: "Add divider",
        }),
      ],
      context: Model.make("ChatPageContext", { app: "data-sources" }),
      model: "test-model",
      retryContext: undefined,
      schema: EMPTY_SCHEMA,
      apiKey: "test-key",
      referer: "https://test.local",
    });

    expect(forgedTurn.attemptCount).toBe(1);
    expect(forgedTurn.result.dashboardBlock).toBeUndefined();
    expect(forgedTurn.result.dashboardEditRejected).toEqual({
      kind: "insert",
      reason: "unavailable",
    });
    expect(forgedTurn.result.assistantText).toBe("");
  });

  it("strips misleading SQL summary when a primary SQL call is mixed with renameDashboard", () => {
    const mixed = parseOpenRouterResponse({
      message: {
        tool_calls: [
          {
            function: {
              name: "generateSql",
              arguments: JSON.stringify({
                sql: "SELECT 1",
                summary: "Renamed dashboard and counted rows.",
              }),
            },
          },
          {
            function: {
              name: "renameDashboard",
              arguments: JSON.stringify({ title: "Applications" }),
            },
          },
        ],
      },
      attemptText: "Renamed dashboard and counted rows.",
      lastUserPrompt: "Rename and count",
      priorClarifications: 0,
      columns: [],
      app: "dashboards",
      dashboardId: DASHBOARD_ID,
    });

    expect(mixed.generatedSql?.sql).toBe("SELECT 1");
    expect(mixed.dashboardRename).toBeUndefined();
    expect(mixed.text).toBe("");
  });

  it("terminates immediately on invalid or conflicting dashboard calls without escalating into empty/prose attempts", async () => {
    sendOpenRouterRequestMock
      .mockResolvedValueOnce({
        text: "Renamed it!",
        message: {
          tool_calls: [
            {
              function: {
                name: "renameDashboard",
                arguments: JSON.stringify({ title: "   " }),
              },
            },
          ],
        },
        usage: OpenRouterUsage.empty,
      })
      .mockResolvedValueOnce({
        text: "Should never be called",
        message: {},
        usage: OpenRouterUsage.empty,
      });

    const invalidTurn = await runChatTurn({
      messages: [
        Model.make("ChatClientMessage", {
          role: "user",
          content: "Rename dashboard",
        }),
      ],
      context: Model.make("ChatPageContext", {
        app: "dashboards",
        dashboardId: DASHBOARD_ID,
      }),
      model: "test-model",
      retryContext: undefined,
      schema: EMPTY_SCHEMA,
      apiKey: "test-key",
      referer: "https://test.local",
    });

    expect(invalidTurn.attemptCount).toBe(1);
    expect(sendOpenRouterRequestMock).toHaveBeenCalledTimes(1);
    expect(invalidTurn.result.dashboardRename).toBeUndefined();
    expect(invalidTurn.result.dashboardEditRejected).toEqual({
      kind: "rename",
      reason: "invalid",
    });
    expect(invalidTurn.result.assistantText).toBe("");
  });
});
