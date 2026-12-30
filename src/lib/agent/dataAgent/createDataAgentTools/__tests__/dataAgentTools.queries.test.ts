import { RESERVED_AI_TOOL_NAMES } from "@avandar/plugin-manifest";
import { describe, expect, it, vi } from "vitest";
import {
  ALIASES,
  createHost,
  DATASET_ID,
  textOf,
} from "@/lib/agent/dataAgent/createDataAgentTools/__tests__/dataAgentTools.fixtures";
import { createAskUserTool } from "@/lib/agent/dataAgent/createDataAgentTools/askUserTool";
import { createAddDashboardBlockTool } from "@/lib/agent/dataAgent/createDataAgentTools/createAddDashboardBlockTool/createAddDashboardBlockTool";
import { createDescribeColumnsTool } from "@/lib/agent/dataAgent/createDataAgentTools/createDescribeColumnsTool/createDescribeColumnsTool";
import { createLookupValuesTool } from "@/lib/agent/dataAgent/createDataAgentTools/lookupValuesTool";
import { createPlanQueryTool } from "@/lib/agent/dataAgent/createDataAgentTools/planQueryTool";
import { createRunQueryTool } from "@/lib/agent/dataAgent/createDataAgentTools/runQueryTool";
import { createDataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import type { DataAgentQueryOutcome } from "@/lib/agent/dataAgent/DataAgentHost";
import type { QueryPlan } from "@/lib/agent/dataAgent/queryPlan/QueryPlan";

describe("run_query", () => {
  async function _run(outcome: DataAgentQueryOutcome) {
    const state = createDataAgentRunState();
    const host = createHost({ showQuery: vi.fn().mockResolvedValue(outcome) });
    const tool = createRunQueryTool({ host, aliases: ALIASES, state });
    const result = await tool.execute("call-1", {
      sql: 'SELECT "deaths" FROM "t0"',
      summary: "All deaths.",
    });
    return { result, state, host };
  }

  it("runs the SQL with dataset ids and ends the turn on rows", async () => {
    const { result, host } = await _run({
      kind: "rows",
      columns: [{ name: "deaths", type: "BIGINT" }],
      rowCount: 3,
    });

    expect(host.showQuery).toHaveBeenCalledWith(
      expect.objectContaining({ sql: `SELECT "deaths" FROM "${DATASET_ID}"` }),
    );
    expect(result.terminate).toBe(true);
    expect(textOf(result)).toBe("Shown to the user: 3 rows; columns deaths.");
  });

  it("hands an empty result back to the model and asks for escalation", async () => {
    const { result, state } = await _run({
      kind: "empty",
      columns: [],
      rowCount: 0,
    });

    expect(result.terminate).toBe(false);
    expect(state.needsEscalation).toBe(true);
    expect(textOf(result)).toContain("No rows matched");
  });

  it("does not show a query when the turn asks about columns", async () => {
    const state = createDataAgentRunState();
    state.userTexts = [
      "Are these two datasets appendable? Do they have the same columns?",
    ];
    const host = createHost({
      showQuery: vi.fn().mockResolvedValue({
        kind: "rows",
        columns: [],
        rowCount: 1,
      }),
    });
    const tool = createRunQueryTool({ host, aliases: ALIASES, state });

    const result = await tool.execute("call-1", {
      sql: 'SELECT "deaths" FROM "t0"',
      summary: "Column list.",
    });

    expect(host.showQuery).not.toHaveBeenCalled();
    expect(state.lastQuery).toBeUndefined();
    expect(state.needsEscalation).toBe(false);
    expect(textOf(result)).toContain("DATASETS");
  });

  it("strips literals from errors before the model sees them", async () => {
    const { result } = await _run({
      kind: "failed",
      error: "Conversion Error: Could not convert string 'Jane Doe' to INT64",
    });

    expect(result.isError).toBe(true);
    expect(textOf(result)).not.toContain("Jane Doe");
  });
});

describe("plan_query", () => {
  const DATASETS = [
    {
      id: DATASET_ID,
      name: "deaths.csv",
      columns: [
        { name: "state", dataType: "varchar" },
        { name: "deaths", dataType: "bigint" },
      ],
    },
  ];
  const PLAN: QueryPlan = {
    measures: [{ table: "t0", column: "deaths", name: "deaths" }],
    filters: [{ column: "state", values: ["Ohio", "All states"] }],
    from: "",
    to: "",
    relativePeriod: "none",
    timeGrain: "none",
    groupBy: [],
    calculation: "none",
    populationColumn: "",
    order: "time",
    limit: 0,
    onePerGroup: false,
    summary: "Deaths in Ohio.",
  };

  it("refuses filter values the data does not hold, before running", async () => {
    const host = createHost({
      readColumnValues: vi.fn().mockResolvedValue(["Ohio"]),
    });
    const tool = createPlanQueryTool(
      { host, aliases: ALIASES, state: createDataAgentRunState() },
      DATASETS,
    );

    const result = await tool.execute("call-1", PLAN);

    expect(host.showQuery).not.toHaveBeenCalled();
    expect(textOf(result)).toContain(
      '"All states" is not stored in t0."state"',
    );
  });

  it("runs the compiled SQL when every filter value is stored", async () => {
    const host = createHost({
      readColumnValues: vi.fn().mockResolvedValue(["Ohio", "All states"]),
      showQuery: vi.fn().mockResolvedValue({
        kind: "rows",
        columns: [{ name: "deaths", type: "BIGINT" }],
        rowCount: 1,
      }),
    });
    const tool = createPlanQueryTool(
      { host, aliases: ALIASES, state: createDataAgentRunState() },
      DATASETS,
    );

    await tool.execute("call-1", PLAN);

    expect(host.showQuery).toHaveBeenCalledWith(
      expect.objectContaining({
        sql: expect.stringContaining(`FROM "${DATASET_ID}"`),
      }),
    );
  });
});

describe("built-in tool names", () => {
  it("are all reserved, so no plugin AI tool can take the name of a tool either agent offers", () => {
    const state = createDataAgentRunState();
    const host = createHost();
    const queryContext = { host, aliases: ALIASES, state };
    const builtInTools = [
      createRunQueryTool(queryContext),
      createPlanQueryTool(queryContext, []),
      createLookupValuesTool({ host, aliases: ALIASES, datasets: [], state }),
      createAskUserTool({ host, state }),
      createAddDashboardBlockTool({ context: queryContext }),
      createDescribeColumnsTool({
        host,
        aliases: ALIASES,
        datasets: [],
        state,
      }),
    ];

    expect(RESERVED_AI_TOOL_NAMES).toEqual(
      expect.arrayContaining(
        builtInTools.map((tool) => {
          return tool.name;
        }),
      ),
    );
  });
});
