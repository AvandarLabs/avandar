import { AgentQueryResult } from "@/components/ChatPanel/ChatThread/AgentQueryResultPart/AgentQueryResult";
import { askConversationDataAgent } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/dataAgentTurnHelpers";
import { createFakeConversation, makeConversationTurn } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentTurnHelpers/__tests__/dataAgentTurnHelpers.fixtures";
import { describe, expect, it, vi } from "vitest";
import {
  createAssistantMessage,
  createEndingStreamFn,
  HOST,
  MODEL,
  scriptedStream,
  textMessage,
  toolCallMessage,
} from "@/lib/agent/dataAgent/createDataAgent/__tests__/createDataAgent.fixtures";
import { createDataAgent } from "@/lib/agent/dataAgent/createDataAgent/createDataAgent";
import { MAX_QUERY_RUNS_PER_ANSWER } from "@/lib/agent/dataAgent/createDataAgentTools/runQueryTool";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type { StreamFn } from "@earendil-works/pi-agent-core";
import type { JsonObject } from "@earendil-works/pi-ai";

const TEST_POLICY = { primary: { model: MODEL, thinkingLevel: "off" as const } };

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
      conversation.results.push(AgentQueryResult.create({ sql: "SELECT 1", title: "Rows" }));
      return { kind: "rows", columns: [{ name: "n" }], rowCount: 1 };
    });
    conversation.dataAgent = createDataAgent({ datasets: [], host: _makeHost({ showQuery, renameDashboard }), policy: TEST_POLICY, streamFn: scriptedStream([_batchCall([
      { id: "q", name: "run_query", arguments: { sql: "SELECT 1", summary: "Counted rows and renamed dashboard" } },
      { id: "r", name: "rename_dashboard", arguments: { dashboard: "current", title: "New" } },
    ])]), today: "2026-12-21" });
    const result = await askConversationDataAgent({ conversations: new Map([["workspace-1:0", conversation]]), turn: makeConversationTurn("Count and rename"), createConversation: vi.fn() });
    expect(renameDashboard).not.toHaveBeenCalled();
    expect(result.content?.[0]).toEqual({ type: "text", text: "The query result is shown. The dashboard was not renamed." });
    expect(result.content?.length).toBeGreaterThan(1);
  });

  it("does not report a failed chart when a cap-final query skips its add", async () => {
    const failures = Array.from({ length: MAX_QUERY_RUNS_PER_ANSWER - 1 }, (_, i) => _batchCall([{ id: `f${i}`, name: "run_query", arguments: { sql: "SELECT 1", summary: "Try" } }]));
    const showQuery = vi.fn().mockResolvedValueOnce({ kind: "failed", error: "bad" }).mockResolvedValueOnce({ kind: "failed", error: "bad" }).mockResolvedValue({ kind: "rows", columns: [{ name: "n" }], rowCount: 1 });
    const addDashboardBlock = vi.fn();
    const agent = createDataAgent({ datasets: [], host: _makeHost({ showQuery, addDashboardBlock }), policy: TEST_POLICY, streamFn: scriptedStream([...failures, _batchCall([
      { id: "q", name: "run_query", arguments: { sql: "SELECT 1", summary: "Count" } },
      { id: "a", name: "add_dashboard_block", arguments: { dashboard: "current", summary: "Chart", block: { kind: "HeadingBlock", text: "Chart" } } },
    ])]), today: "2026-12-21" });
    const conversation = createFakeConversation();
    conversation.dataAgent = agent;
    const result = await askConversationDataAgent({ conversations: new Map([["workspace-1:0", conversation]]), turn: makeConversationTurn("Count and add"), createConversation: vi.fn() });
    expect(addDashboardBlock).not.toHaveBeenCalled();
    expect(result.content?.[0]).toEqual({ type: "text", text: "The query result is shown. No block was added to the dashboard." });
  });

  it("shows the verified rename when rename precedes a query", async () => {
    const conversation = createFakeConversation();
    const showQuery = vi.fn();
    const renameDashboard = vi.fn().mockResolvedValue({ kind: "added_to_editor" });
    conversation.dataAgent = createDataAgent({ datasets: [], host: _makeHost({ showQuery, renameDashboard }), policy: TEST_POLICY, streamFn: scriptedStream([_batchCall([
      { id: "r", name: "rename_dashboard", arguments: { dashboard: "current", title: "New" } },
      { id: "q", name: "run_query", arguments: { sql: "SELECT 1", summary: "Count" } },
    ])]), today: "2026-12-21" });
    const result = await askConversationDataAgent({ conversations: new Map([["workspace-1:0", conversation]]), turn: makeConversationTurn("Rename and count"), createConversation: vi.fn() });
    expect(showQuery).not.toHaveBeenCalled();
    expect(result.content?.[0]).toEqual({ type: "text", text: 'Renamed this dashboard to "New". Remember to Save your changes.' });
  });

  it("sends only kept history to the successor after a canceled lookup consent", async () => {
    let resolveConsent!: (approved: boolean) => void;
    const controller = new AbortController();
    const approveValuesForModel = vi.fn(() => new Promise<boolean>((resolve) => {
      resolveConsent = resolve;
    }));
    const script = scriptedStream([
      textMessage("Kept answer"),
      toolCallMessage("lookup_values", {
        table: "t0", column: "status",
        values: [{ named: "Late approved value", forms: [] }],
        question: "Canceled lookup question",
      }),
      textMessage("Successor answer"),
    ]);
    const abortedStream = createEndingStreamFn("aborted");
    let isSuccessor = false;
    const successorMessages: string[] = [];
    const streamFn: StreamFn = (...args) => {
      if (isSuccessor) {
        successorMessages.push(JSON.stringify(args[1].messages));
      }
      if (args[2]?.signal?.aborted) {
        return abortedStream(...args);
      }
      return script(...args);
    };
    const dataAgent = createDataAgent({
      datasets: [{ id: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa", name: "Cases", columns: [{ name: "status", dataType: "VARCHAR" }] }],
      host: _makeHost({
        readColumnValues: vi.fn().mockResolvedValue(["Late approved value"]),
        approveValuesForModel,
        isTurnActive: () => !controller.signal.aborted,
      }),
      policy: TEST_POLICY,
      streamFn,
      today: "2026-12-21",
    });
    await dataAgent.ask("Kept question");
    const keptTranscript = structuredClone(dataAgent.agent.state.messages);
    const canceled = dataAgent.ask("Canceled lookup question", { signal: controller.signal });
    await vi.waitFor(() => expect(approveValuesForModel).toHaveBeenCalledTimes(1));
    // The conversation lifecycle aborts Pi along with the per-ask signal.
    controller.abort();
    dataAgent.agent.abort();
    resolveConsent(true);
    const canceledReply = await canceled;
    expect.soft(dataAgent.agent.state.messages).toEqual(keptTranscript);
    expect.soft(canceledReply.state.userTexts).toEqual(["Kept question"]);
    expect.soft(canceledReply.state.valuesSentToModel).toEqual([]);
    expect.soft(canceledReply.state.questions).toEqual([]);

    isSuccessor = true;
    const successor = await dataAgent.ask("Continue from the kept answer");
    expect(successor.text).toBe("Successor answer");
    expect.soft(successor.state.userTexts).toEqual(["Kept question", "Continue from the kept answer"]);
    expect(successorMessages).toHaveLength(1);
    const successorPayload = successorMessages[0]!;
    expect.soft(successorPayload).not.toContain("Late approved value");
    expect.soft(successorPayload).not.toContain("Canceled lookup question");
    expect(JSON.parse(successorPayload)).toEqual([
      ...keptTranscript,
      { role: "user", content: [{ type: "text", text: "Continue from the kept answer" }], timestamp: expect.any(Number) },
    ]);
  });

  it("stops after rename_dashboard in a [rename_dashboard, run_query] batch without running SQL or a second model call", async () => {
    const showQuery = vi.fn();
    const renameDashboard = vi
      .fn()
      .mockResolvedValue({ kind: "added_to_editor" });
    const agent = createDataAgent({
      datasets: [],
      host: _makeHost({ showQuery, renameDashboard }),
      policy: TEST_POLICY,
      streamFn: scriptedStream([
        _batchCall([
          {
            id: "c1",
            name: "rename_dashboard",
            arguments: { dashboard: "current", title: "Applications" },
          },
          {
            id: "c2",
            name: "run_query",
            arguments: { sql: 'SELECT 1 FROM "t0"', summary: "Should not run" },
          },
        ]),
      ]),
      today: "2026-12-21",
    });

    const reply = await agent.ask("Rename to Applications");
    expect(renameDashboard).toHaveBeenCalledTimes(1);
    expect(showQuery).not.toHaveBeenCalled();
    expect(reply.usage.calls).toBe(1);
    expect(reply.state.dashboardAction).toEqual({
      kind: "rename",
      outcome: { kind: "added_to_editor" },
      title: "Applications",
    });
  });

  it("stops after run_query rows in a reversed [run_query, rename_dashboard] batch", async () => {
    const showQuery = vi.fn().mockResolvedValue({
      kind: "rows",
      columns: [{ name: "total" }],
      rowCount: 1,
    });
    const renameDashboard = vi.fn();
    const agent = createDataAgent({
      datasets: [],
      host: _makeHost({ showQuery, renameDashboard }),
      policy: TEST_POLICY,
      streamFn: scriptedStream([
        _batchCall([
          {
            id: "c1",
            name: "run_query",
            arguments: {
              sql: 'SELECT COUNT(*) AS "total" FROM "t0"',
              summary: "Total rows",
            },
          },
          {
            id: "c2",
            name: "rename_dashboard",
            arguments: { dashboard: "current", title: "Should not rename" },
          },
        ]),
      ]),
      today: "2026-12-21",
    });

    const reply = await agent.ask("Count rows");
    expect(showQuery).toHaveBeenCalledTimes(1);
    expect(renameDashboard).not.toHaveBeenCalled();
    expect(reply.text).toBe("Total rows");
    expect(reply.state.dashboardAction).toBeUndefined();
  });

  it("enforces single terminating effect across [ask_user (deferred), rename_dashboard] and prioritizes rename over prior chart cap", async () => {
    const askUser = vi.fn().mockResolvedValue({ kind: "deferred" });
    const renameDashboard = vi.fn();
    const agent = createDataAgent({
      datasets: [],
      host: _makeHost({ askUser, renameDashboard }),
      policy: TEST_POLICY,
      streamFn: scriptedStream([
        _batchCall([
          {
            id: "c1",
            name: "ask_user",
            arguments: {
              question: "Which metric?",
              options: ["Cases", "Deaths"],
            },
          },
          {
            id: "c2",
            name: "rename_dashboard",
            arguments: { dashboard: "current", title: "Ignored" },
          },
        ]),
      ]),
      today: "2026-12-21",
    });
    const deferredReply = await agent.ask("Help");
    expect(askUser).toHaveBeenCalledTimes(1);
    expect(renameDashboard).not.toHaveBeenCalled();
    expect(deferredReply.state.isWaitingForUser).toBe(true);

    const checkQuery = vi.fn().mockResolvedValue({
      kind: "failed",
      error: "syntax error",
    });
    const renameOk = vi.fn().mockResolvedValue({ kind: "added_to_editor" });
    const failTurns = Array.from(
      { length: MAX_QUERY_RUNS_PER_ANSWER - 1 },
      (_, i) => {
        return _batchCall([
          {
            id: `f${i}`,
            name: "add_dashboard_block",
            arguments: {
              dashboard: "current",
              summary: "Chart",
              block: {
                kind: "DataViz",
                prompt: "Bad chart",
                sql: 'SELECT * FROM "t0"',
                vizType: "table",
              },
            },
          },
        ]);
      },
    );
    const agent2 = createDataAgent({
      datasets: [],
      host: _makeHost({ checkQuery, renameDashboard: renameOk }),
      policy: TEST_POLICY,
      streamFn: scriptedStream([
        ...failTurns,
        _batchCall([
          {
            id: "r1",
            name: "rename_dashboard",
            arguments: { dashboard: "current", title: "Applications" },
          },
        ]),
      ]),
      today: "2026-12-21",
    });
    const renamedReply = await agent2.ask("Chart then rename");
    expect(renamedReply.failure).toBeUndefined();
    expect(renamedReply.state.dashboardAction?.kind).toBe("rename");
  });

  it("blocks preliminary lookup_values and plan_query after rename_dashboard and terminates after deferred lookup_values", async () => {
    const dataset = {
      id: "ds-1",
      name: "Cases",
      columns: [{ name: "status", dataType: "VARCHAR" }],
    };
    const readColumnValues = vi.fn().mockResolvedValue(["Open", "Closed"]);
    const askUser = vi.fn().mockResolvedValue({ kind: "deferred" });
    const renameDashboard = vi
      .fn()
      .mockResolvedValue({ kind: "added_to_editor" });

    // [lookup_values (deferred), rename_dashboard]
    const deferredAgent = createDataAgent({
      datasets: [dataset],
      host: _makeHost({ readColumnValues, askUser, renameDashboard }),
      policy: TEST_POLICY,
      streamFn: scriptedStream([
        _batchCall([
          {
            id: "l1",
            name: "lookup_values",
            arguments: {
              table: "t0",
              column: "status",
              values: [{ named: "Pending", forms: [] }],
              question: "Which status?",
            },
          },
          {
            id: "r1",
            name: "rename_dashboard",
            arguments: { dashboard: "current", title: "Should not run" },
          },
        ]),
      ]),
      today: "2026-12-21",
    });
    const deferredReply = await deferredAgent.ask("Filter pending and rename");
    expect(askUser).toHaveBeenCalledTimes(1);
    expect(renameDashboard).not.toHaveBeenCalled();
    expect(deferredReply.state.isWaitingForUser).toBe(true);
    expect(deferredReply.text).toBe("");

    // [rename_dashboard, lookup_values]
    readColumnValues.mockClear();
    const renameBeforeLookup = createDataAgent({
      datasets: [dataset],
      host: _makeHost({ readColumnValues, renameDashboard }),
      policy: TEST_POLICY,
      streamFn: scriptedStream([
        _batchCall([
          {
            id: "r2",
            name: "rename_dashboard",
            arguments: { dashboard: "current", title: "Renamed" },
          },
          {
            id: "l2",
            name: "lookup_values",
            arguments: {
              table: "t0",
              column: "status",
              values: [{ named: "Open", forms: [] }],
              question: "Which status?",
            },
          },
        ]),
      ]),
      today: "2026-12-21",
    });
    await renameBeforeLookup.ask("Rename then lookup");
    expect(renameDashboard).toHaveBeenCalledTimes(1);
    expect(readColumnValues).not.toHaveBeenCalled();

    // [rename_dashboard, plan_query]
    const showQuery = vi.fn();
    const renameBeforePlan = createDataAgent({
      datasets: [dataset],
      host: _makeHost({ readColumnValues, showQuery, renameDashboard }),
      policy: TEST_POLICY,
      queryTools: "plan",
      streamFn: scriptedStream([
        _batchCall([
          {
            id: "r3",
            name: "rename_dashboard",
            arguments: { dashboard: "current", title: "Renamed" },
          },
          {
            id: "p1",
            name: "plan_query",
            arguments: {
              measures: [{ table: "t0", op: "count", alias: "n" }],
              filters: [{ column: "status", values: ["Open"] }],
              groups: [],
              summary: "Count",
            },
          },
        ]),
      ]),
      today: "2026-12-21",
    });
    await renameBeforePlan.ask("Rename then plan");
    expect(readColumnValues).not.toHaveBeenCalled();
    expect(showQuery).not.toHaveBeenCalled();

    // Duplicate dashboard tools [add_dashboard_block, rename_dashboard]
    renameDashboard.mockClear();
    const addDashboardBlock = vi
      .fn()
      .mockResolvedValue({ kind: "added_to_editor" });
    const dupAgent = createDataAgent({
      datasets: [dataset],
      host: _makeHost({ addDashboardBlock, renameDashboard }),
      policy: TEST_POLICY,
      streamFn: scriptedStream([
        _batchCall([
          {
            id: "a1",
            name: "add_dashboard_block",
            arguments: {
              dashboard: "current",
              summary: "Added heading",
              block: { kind: "HeadingBlock", text: "Top" },
            },
          },
          {
            id: "r4",
            name: "rename_dashboard",
            arguments: { dashboard: "current", title: "Should not run" },
          },
        ]),
      ]),
      today: "2026-12-21",
    });
    await dupAgent.ask("Add heading and rename");
    expect(addDashboardBlock).toHaveBeenCalledTimes(1);
    expect(renameDashboard).not.toHaveBeenCalled();
  });

  it("reports chart_not_built when DataViz chart checks hit MAX_QUERY_RUNS_PER_ANSWER", async () => {
    const checkQuery = vi.fn().mockResolvedValue({
      kind: "failed",
      error: "syntax error",
    });
    const badChartTurns = Array.from(
      { length: MAX_QUERY_RUNS_PER_ANSWER },
      (_, i) => {
        return _batchCall([
          {
            id: `c${i}`,
            name: "add_dashboard_block",
            arguments: {
              dashboard: "current",
              summary: "Chart",
              block: {
                kind: "DataViz",
                prompt: "Bad chart",
                sql: 'SELECT * FROM "t0"',
                vizType: "table",
              },
            },
          },
        ]);
      },
    );
    const agent = createDataAgent({
      datasets: [],
      host: _makeHost({ checkQuery }),
      policy: TEST_POLICY,
      streamFn: scriptedStream(badChartTurns),
      today: "2026-12-21",
    });
    const reply = await agent.ask("Add a broken chart");
    expect(checkQuery).toHaveBeenCalledTimes(MAX_QUERY_RUNS_PER_ANSWER);
    expect(reply.failure).toBe("chart_not_built");
  });
});
