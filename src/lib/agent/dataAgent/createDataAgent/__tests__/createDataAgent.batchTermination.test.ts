import { describe, expect, it, vi } from "vitest";
import { AgentQueryResult } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import {
  createFakeConversation,
  DEFAULT_CONVERSATION_KEY,
  makeConversationTurn,
} from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/__tests__/dataAgentTurnHelpers.fixtures";
import { askConversationDataAgent } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import {
  createAssistantMessage,
  HOST,
  MODEL,
  scriptedStream,
} from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";
import { createDataAgent } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import { MAX_QUERY_RUNS_PER_ANSWER } from "@/lib/agent/dataAgent/createDataAgentTools/runQueryTool";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type { JsonObject } from "@earendil-works/pi-ai";

const TEST_POLICY = {
  primary: { model: MODEL, thinkingLevel: "off" as const },
};

function _makeHost(overrides: Partial<DataAgentHost>): DataAgentHost {
  return {
    ...HOST,
    approveValuesForModel: vi.fn().mockResolvedValue(true),
    addDashboardBlock: vi.fn().mockResolvedValue({ kind: "added_to_editor" }),
    checkQuery: vi.fn().mockResolvedValue({
      kind: "rows",
      columns: [{ name: "n" }],
      rowCount: 1,
    }),
    ...overrides,
  };
}

function _batchCall(
  calls: ReadonlyArray<{ id: string; name: string; arguments: JsonObject }>,
) {
  return createAssistantMessage(
    calls.map((call) => {
      return { type: "toolCall" as const, ...call };
    }),
    "toolUse",
  );
}

describe("createDataAgent Pi batch termination and outcome priority", () => {
  it("shows verified copy when a query skips a rename", async () => {
    const conversation = createFakeConversation();
    const renameDashboard = vi.fn();
    const showQuery = vi.fn().mockImplementation(async () => {
      conversation.results.push(
        AgentQueryResult.create({ sql: "SELECT 1", title: "Rows" }),
      );
      return { kind: "rows", columns: [{ name: "n" }], rowCount: 1 };
    });
    conversation.dataAgent = createDataAgent({
      datasets: [],
      host: _makeHost({ showQuery, renameDashboard }),
      policy: TEST_POLICY,
      streamFn: scriptedStream([
        _batchCall([
          {
            id: "q",
            name: "run_query",
            arguments: {
              sql: "SELECT 1",
              summary: "Counted rows and renamed dashboard",
            },
          },
          {
            id: "r",
            name: "rename_dashboard",
            arguments: { dashboard: "current", title: "New" },
          },
        ]),
      ]),
      today: "2026-12-21",
    });
    const result = await askConversationDataAgent({
      conversations: new Map([[DEFAULT_CONVERSATION_KEY, conversation]]),
      turn: makeConversationTurn("Count and rename"),
      createConversation: vi.fn(),
    });
    expect(renameDashboard).not.toHaveBeenCalled();
    expect(result.content?.[0]).toEqual({
      type: "text",
      text: "The query result is shown. The dashboard was not renamed.",
    });
    expect(result.content?.length).toBeGreaterThan(1);
  });

  it("does not report a failed chart when a cap-final query skips its add", async () => {
    const failures = Array.from(
      { length: MAX_QUERY_RUNS_PER_ANSWER - 1 },
      (_, idx) => {
        return _batchCall([
          {
            id: `f${idx}`,
            name: "run_query",
            arguments: { sql: "SELECT 1", summary: "Try" },
          },
        ]);
      },
    );
    const showQuery = vi
      .fn()
      .mockResolvedValueOnce({ kind: "failed", error: "bad" })
      .mockResolvedValueOnce({ kind: "failed", error: "bad" })
      .mockResolvedValue({
        kind: "rows",
        columns: [{ name: "n" }],
        rowCount: 1,
      });
    const addDashboardBlock = vi.fn();
    const agent = createDataAgent({
      datasets: [],
      host: _makeHost({ showQuery, addDashboardBlock }),
      policy: TEST_POLICY,
      streamFn: scriptedStream([
        ...failures,
        _batchCall([
          {
            id: "q",
            name: "run_query",
            arguments: { sql: "SELECT 1", summary: "Count" },
          },
          {
            id: "a",
            name: "add_dashboard_block",
            arguments: {
              dashboard: "current",
              summary: "Chart",
              block: { kind: "HeadingBlock", text: "Chart" },
            },
          },
        ]),
      ]),
      today: "2026-12-21",
    });
    const conversation = createFakeConversation();
    conversation.dataAgent = agent;
    const result = await askConversationDataAgent({
      conversations: new Map([[DEFAULT_CONVERSATION_KEY, conversation]]),
      turn: makeConversationTurn("Count and add"),
      createConversation: vi.fn(),
    });
    expect(addDashboardBlock).not.toHaveBeenCalled();
    expect(result.content?.[0]).toEqual({
      type: "text",
      text: "The query result is shown. No block was added to the dashboard.",
    });
  });

  it("shows the verified rename when rename precedes a query", async () => {
    const conversation = createFakeConversation();
    const showQuery = vi.fn();
    const renameDashboard = vi
      .fn()
      .mockResolvedValue({ kind: "added_to_editor" });
    conversation.dataAgent = createDataAgent({
      datasets: [],
      host: _makeHost({ showQuery, renameDashboard }),
      policy: TEST_POLICY,
      streamFn: scriptedStream([
        _batchCall([
          {
            id: "r",
            name: "rename_dashboard",
            arguments: { dashboard: "current", title: "New" },
          },
          {
            id: "q",
            name: "run_query",
            arguments: { sql: "SELECT 1", summary: "Count" },
          },
        ]),
      ]),
      today: "2026-12-21",
    });
    const result = await askConversationDataAgent({
      conversations: new Map([[DEFAULT_CONVERSATION_KEY, conversation]]),
      turn: makeConversationTurn("Rename and count"),
      createConversation: vi.fn(),
    });
    expect(showQuery).not.toHaveBeenCalled();
    expect(result.content?.[0]).toEqual({
      type: "text",
      text: 'Renamed this dashboard to "New". Remember to Save your changes.',
    });
  });
});
