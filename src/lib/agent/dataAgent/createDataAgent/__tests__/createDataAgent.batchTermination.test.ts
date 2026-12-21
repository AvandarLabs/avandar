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
