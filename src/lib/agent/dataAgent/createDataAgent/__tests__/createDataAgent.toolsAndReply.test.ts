import { propEq } from "@avandar/utils";
import { describe, expect, it, vi } from "vitest";
import { DATA_AGENT_TOOLS_BY_PROMPT_ID } from "$/agent/dataAgent/dataAgentTools";
import {
  createAssistantMessage,
  FIT_DECLARATION,
  HOST,
} from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";
import {
  getDataAgentReplyFailureFromMessages,
  getDataAgentReplyTextFromMessages,
} from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import { createDataAgentToolList } from "@/lib/agent/dataAgent/createDataAgent/createDataAgentToolList";
import { createDataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import type { CreateDataAgentOptions } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";

function _options(
  overrides: Partial<CreateDataAgentOptions>,
): CreateDataAgentOptions {
  return {
    datasets: [],
    host: HOST,
    policy: {} as CreateDataAgentOptions["policy"],
    streamFn: vi.fn(),
    today: "2026-11-11",
    ...overrides,
  };
}

function _namesOf(options: CreateDataAgentOptions): string[] {
  return createDataAgentToolList(options, [], createDataAgentRunState()).map(
    (tool) => {
      return tool.name;
    },
  );
}

describe("createDataAgentToolList", () => {
  it.each([
    "data-agent-v1",
    "data-agent-v2",
    "data-agent-v3",
    "data-agent-v4",
    "data-agent-v5",
  ] as const)("leaves the dashboard tool out for %s", (promptId) => {
    expect(_namesOf(_options({ promptId }))).not.toContain(
      "add_dashboard_block",
    );
  });

  it("includes add_dashboard_block for the v6 prompt", () => {
    expect(_namesOf(_options({ promptId: "data-agent-v6" }))).toContain(
      "add_dashboard_block",
    );
  });

  it("adds it beside plan_query for the offline plan style", () => {
    expect(
      _namesOf(_options({ promptId: "data-agent-v6", queryTools: "plan" })),
    ).toEqual(["plan_query", "run_query", "ask_user", "add_dashboard_block"]);
  });

  it("leaves the dashboard tool out when the caller does not offer it", () => {
    expect(
      _namesOf(
        _options({
          promptId: "data-agent-v6",
          shouldOfferDashboardTool: () => {
            return false;
          },
        }),
      ),
    ).toEqual(["run_query", "lookup_values", "ask_user"]);
  });

  it("keeps the plugin tools when the caller does not offer the dashboard tool", () => {
    expect(
      _namesOf(
        _options({
          promptId: "data-agent-v6",
          shouldOfferDashboardTool: () => {
            return false;
          },
          getPluginAiTools: () => {
            return [FIT_DECLARATION];
          },
          runPluginAiTool: vi.fn(),
        }),
      ),
    ).toEqual(["run_query", "lookup_values", "ask_user", FIT_DECLARATION.name]);
  });

  it("never offers the dashboard tool to a version that does not serve it", () => {
    expect(
      _namesOf(
        _options({
          promptId: "data-agent-v5",
          shouldOfferDashboardTool: () => {
            return true;
          },
        }),
      ),
    ).not.toContain("add_dashboard_block");
  });

  it("lists v6's built-in tools, then the plugin tools, as the proxy does", () => {
    expect(
      _namesOf(
        _options({
          promptId: "data-agent-v6",
          getPluginAiTools: () => {
            return [FIT_DECLARATION];
          },
          runPluginAiTool: vi.fn(),
        }),
      ),
    ).toEqual([
      "run_query",
      "lookup_values",
      "ask_user",
      "add_dashboard_block",
      FIT_DECLARATION.name,
    ]);
  });

  it("matches browser and proxy add_dashboard_block schemas across v6 and v7", () => {
    const v6Browser = createDataAgentToolList(
      _options({ promptId: "data-agent-v6" }),
      [],
      createDataAgentRunState(),
    ).find(propEq("name", "add_dashboard_block"));
    const v6Proxy = DATA_AGENT_TOOLS_BY_PROMPT_ID["data-agent-v6"].find(
      propEq("name", "add_dashboard_block"),
    );
    const v7Browser = createDataAgentToolList(
      _options({ promptId: "data-agent-v7" }),
      [],
      createDataAgentRunState(),
    ).find(propEq("name", "add_dashboard_block"));
    const v7Proxy = DATA_AGENT_TOOLS_BY_PROMPT_ID["data-agent-v7"].find(
      propEq("name", "add_dashboard_block"),
    );

    expect(v6Browser?.parameters).toEqual(v6Proxy?.parameters);
    expect(v7Browser?.parameters).toEqual(v7Proxy?.parameters);
    expect(JSON.stringify(v6Browser?.parameters)).not.toContain("mapId");
    expect(JSON.stringify(v7Browser?.parameters)).toContain("mapId");
  });
});

function _endedOn({
  toolName,
  text = "Let me add that.",
}: Readonly<{
  toolName: string;
  text?: string;
}>): Parameters<typeof getDataAgentReplyTextFromMessages>[0]["messages"] {
  return [
    createAssistantMessage(
      [
        { type: "text", text },
        { type: "toolCall", id: "c1", name: toolName, arguments: {} },
      ],
      "toolUse",
    ),
  ];
}

describe("getDataAgentReplyTextFromMessages", () => {
  it("replies with the dashboard tool's summary when the turn ended on it", () => {
    const state = createDataAgentRunState();
    state.dashboardBlock = { summary: "Added a heading to COVID 2022." };

    expect(
      getDataAgentReplyTextFromMessages({
        messages: _endedOn({ toolName: "add_dashboard_block" }),
        state,
      }),
    ).toBe("Added a heading to COVID 2022.");
  });

  it("marks the chart as not built when its query cap ran out", () => {
    const state = createDataAgentRunState();
    state.queryRuns = 3;
    state.dashboardChartFailedAtCap = true;
    state.needsEscalation = true;
    const messages = _endedOn({ toolName: "add_dashboard_block" });

    expect(
      getDataAgentReplyFailureFromMessages({ messages: messages, state }),
    ).toBe("chart_not_built");
    expect(
      getDataAgentReplyTextFromMessages({ messages: messages, state }),
    ).toBe("");
  });

  it("marks no failure when the dashboard tool placed its block", () => {
    const state = createDataAgentRunState();
    state.queryRuns = 3;
    state.dashboardChartFailedAtCap = true;
    state.dashboardBlock = { summary: "Added a chart." };

    expect(
      getDataAgentReplyFailureFromMessages({
        messages: _endedOn({ toolName: "add_dashboard_block" }),
        state,
      }),
    ).toBeUndefined();
  });

  it("keeps the model's text while the chart query may still be retried", () => {
    const state = createDataAgentRunState();
    state.queryRuns = 2;

    expect(
      getDataAgentReplyTextFromMessages({
        messages: _endedOn({ toolName: "add_dashboard_block" }),
        state,
      }),
    ).toBe("Let me add that.");
    expect(
      getDataAgentReplyFailureFromMessages({
        messages: _endedOn({ toolName: "add_dashboard_block" }),
        state,
      }),
    ).toBeUndefined();
  });

  it("suppresses pre-tool narration and reports map_unavailable when map placement failed", () => {
    const state = createDataAgentRunState();
    state.mapUnavailable = true;
    const messages = _endedOn({
      toolName: "add_dashboard_block",
      text: "Added!",
    });

    expect(
      getDataAgentReplyFailureFromMessages({ messages: messages, state }),
    ).toBe("map_unavailable");
    expect(
      getDataAgentReplyTextFromMessages({ messages: messages, state }),
    ).toBe("");
  });

  it("suppresses pre-tool narration only when a Map tool call has a matching error toolResult, including whitespace-padded kinds", () => {
    const state = createDataAgentRunState();
    const failedAssistant = createAssistantMessage(
      [
        { type: "text", text: "Added!" },
        {
          type: "toolCall",
          id: "c1",
          name: "add_dashboard_block",
          arguments: {
            dashboard: "current",
            block: { kind: " Map ", mapId: 123 },
          },
        },
      ],
      "toolUse",
    );
    const failedMessages = [
      failedAssistant,
      {
        role: "toolResult" as const,
        toolCallId: "c1",
        toolName: "add_dashboard_block",
        content: [{ type: "text" as const, text: "Validation failed" }],
        isError: true,
        timestamp: 1,
      },
    ];

    expect(
      getDataAgentReplyFailureFromMessages({ messages: failedMessages, state }),
    ).toBe("map_unavailable");
    expect(
      getDataAgentReplyTextFromMessages({ messages: failedMessages, state }),
    ).toBe("");

    const nonErrorMessages = [
      failedAssistant,
      {
        role: "toolResult" as const,
        toolCallId: "c1",
        toolName: "add_dashboard_block",
        content: [{ type: "text" as const, text: "No dashboard matched." }],
        details: { outcome: "not_found" },
        isError: false,
        timestamp: 2,
      },
    ];
    expect(
      getDataAgentReplyFailureFromMessages({
        messages: nonErrorMessages,
        state,
      }),
    ).toBe("map_target_unavailable");
    expect(
      getDataAgentReplyTextFromMessages({ messages: nonErrorMessages, state }),
    ).toBe("");

    const abortedOrTurnCap = [failedAssistant];
    expect(
      getDataAgentReplyFailureFromMessages({
        messages: abortedOrTurnCap,
        state,
      }),
    ).toBeUndefined();
    expect(
      getDataAgentReplyTextFromMessages({ messages: abortedOrTurnCap, state }),
    ).toBe("");
  });
});
