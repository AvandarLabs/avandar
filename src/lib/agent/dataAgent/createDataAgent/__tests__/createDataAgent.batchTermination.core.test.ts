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
  it("sends only kept history to the successor after a canceled lookup consent", async () => {
    let resolveConsent!: (approved: boolean) => void;
    const controller = new AbortController();
    const approveValuesForModel = vi.fn(() => {
      return new Promise<boolean>((resolve) => {
        resolveConsent = resolve;
      });
    });
    const script = scriptedStream([
      textMessage("Kept answer"),
      toolCallMessage("lookup_values", {
        table: "t0",
        column: "status",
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
      return args[2]?.signal?.aborted
        ? abortedStream(...args)
        : script(...args);
    };
    const dataAgent = createDataAgent({
      datasets: [
        {
          id: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",
          name: "Cases",
          columns: [{ name: "status", dataType: "VARCHAR" }],
        },
      ],
      host: _makeHost({
        readColumnValues: vi.fn().mockResolvedValue(["Late approved value"]),
        approveValuesForModel,
        isTurnActive: () => {
          return !controller.signal.aborted;
        },
      }),
      policy: TEST_POLICY,
      streamFn,
      today: "2026-12-21",
    });
    await dataAgent.ask({ message: "Kept question" });
    const keptTranscript = structuredClone(dataAgent.agent.state.messages);
    const canceled = dataAgent.ask({
      message: "Canceled lookup question",
      signal: controller.signal,
    });
    await vi.waitFor(() => {
      return expect(approveValuesForModel).toHaveBeenCalledTimes(1);
    });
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
    const successor = await dataAgent.ask({
      message: "Continue from the kept answer",
    });
    expect(successor.text).toBe("Successor answer");
    expect
      .soft(successor.state.userTexts)
      .toEqual(["Kept question", "Continue from the kept answer"]);
    expect(successorMessages).toHaveLength(1);
    const successorPayload = successorMessages[0]!;
    expect.soft(successorPayload).not.toContain("Late approved value");
    expect.soft(successorPayload).not.toContain("Canceled lookup question");
    expect(JSON.parse(successorPayload)).toEqual([
      ...keptTranscript,
      {
        role: "user",
        content: [{ type: "text", text: "Continue from the kept answer" }],
        timestamp: expect.any(Number),
      },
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

    const reply = await agent.ask({ message: "Rename to Applications" });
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

    const reply = await agent.ask({ message: "Count rows" });
    expect(showQuery).toHaveBeenCalledTimes(1);
    expect(renameDashboard).not.toHaveBeenCalled();
    expect(reply.text).toBe("Total rows");
    expect(reply.state.dashboardAction).toBeUndefined();
  });

  it("skips rename_dashboard after a deferred ask_user in the same batch", async () => {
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
    const deferredReply = await agent.ask({ message: "Help" });
    expect(askUser).toHaveBeenCalledTimes(1);
    expect(renameDashboard).not.toHaveBeenCalled();
    expect(deferredReply.state.isWaitingForUser).toBe(true);
  });

  it("reports no failure when a rename follows failed chart checks below the query cap", async () => {
    const checkQuery = vi.fn().mockResolvedValue({
      kind: "failed",
      error: "syntax error",
    });
    const renameOk = vi.fn().mockResolvedValue({ kind: "added_to_editor" });
    const failTurns = Array.from(
      { length: MAX_QUERY_RUNS_PER_ANSWER - 1 },
      (_, idx) => {
        return _batchCall([
          {
            id: `f${idx}`,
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
    const renamedReply = await agent2.ask({ message: "Chart then rename" });
    expect(renamedReply.failure).toBeUndefined();
    expect(renamedReply.state.dashboardAction?.kind).toBe("rename");
  });
});
