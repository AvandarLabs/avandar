import { describe, expect, it, vi } from "vitest";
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

describe("createDataAgent Pi batch tool termination", () => {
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
    const deferredReply = await deferredAgent.ask({
      message: "Filter pending and rename",
    });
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
    await renameBeforeLookup.ask({ message: "Rename then lookup" });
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
    await renameBeforePlan.ask({ message: "Rename then plan" });
    expect(readColumnValues).not.toHaveBeenCalled();
    expect(showQuery).not.toHaveBeenCalled();

    // Duplicate dashboard tools [add_dashboard_block, rename_dashboard]
    renameDashboard.mockClear();
    const addDashboardBlock = vi
      .fn()
      .mockResolvedValue({ kind: "added_to_editor" });
    const duplicateToolsAgent = createDataAgent({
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
    await duplicateToolsAgent.ask({ message: "Add heading and rename" });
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
      (_, idx) => {
        return _batchCall([
          {
            id: `c${idx}`,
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
    const reply = await agent.ask({ message: "Add a broken chart" });
    expect(checkQuery).toHaveBeenCalledTimes(MAX_QUERY_RUNS_PER_ANSWER);
    expect(reply.failure).toBe("chart_not_built");
  });
});
