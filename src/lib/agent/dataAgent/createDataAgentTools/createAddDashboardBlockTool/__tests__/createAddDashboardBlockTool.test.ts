import { describe, expect, it, vi } from "vitest";
import { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias";
import { createAddDashboardBlockTool } from "@/lib/agent/dataAgent/createDataAgentTools/createAddDashboardBlockTool/createAddDashboardBlockTool";
import { createDataAgentRunState } from "@/lib/agent/dataAgent/DataAgentRunState";
import type { DataAgentPromptId } from "$/agent/dataAgent/dataAgentTools";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";

const DATASET_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const ALIASES = SqlTableAlias.fromSchema({
  datasets: [{ id: DATASET_ID, name: "deaths.csv" }],
});
const HEADING = { kind: "HeadingBlock", text: "Deaths in 2022" };
const CHART = {
  kind: "DataViz",
  prompt: "Deaths",
  sql: `SELECT "deaths" FROM "t0" WHERE "state" = 'Ohio'`,
  vizType: "bar",
};

const _ROWS_OUTCOME = {
  kind: "rows",
  columns: [
    { name: "state", type: "VARCHAR" },
    { name: "deaths", type: "INTEGER" },
  ],
  rowCount: 3,
};

function _createHost(overrides: Partial<DataAgentHost> = {}): DataAgentHost {
  return {
    showQuery: vi.fn(),
    readColumnValues: vi.fn(),
    askUser: vi.fn(),
    approveValuesForModel: vi.fn().mockResolvedValue(true),
    checkQuery: vi
      .fn()
      .mockResolvedValue({ kind: "rows", columns: [], rowCount: 3 }),
    addDashboardBlock: vi.fn().mockResolvedValue({ kind: "card_shown" }),
    ...overrides,
  };
}

function _textOf(result: { content: Array<{ type: string }> }): string {
  return result.content
    .map((block) => {
      return "text" in block ? String(block.text) : "";
    })
    .join("\n");
}

type AddOptions = {
  host: DataAgentHost;
  block: Record<string, unknown>;
  state?: ReturnType<typeof createDataAgentRunState>;
  promptId?: DataAgentPromptId;
  summary?: string;
};

async function _add({
  host,
  block,
  state = createDataAgentRunState(),
  promptId,
  summary = "Added a heading to COVID 2022.",
}: Readonly<AddOptions>) {
  const tool = createAddDashboardBlockTool({
    context: { host, aliases: ALIASES, state },
    promptId,
  });
  const result = await tool.execute("call-1", {
    dashboard: "COVID 2022",
    block,
    summary,
  } as Parameters<typeof tool.execute>[1]);
  return { result, state };
}

describe("add_dashboard_block", () => {
  it("shows a card for a text block and ends the turn on its summary", async () => {
    const host = _createHost();
    const { result, state } = await _add({ host, block: HEADING });

    expect(host.addDashboardBlock).toHaveBeenCalledWith({
      dashboard: "COVID 2022",
      block: { kind: "HeadingBlock", text: "Deaths in 2022" },
    });
    expect(host.checkQuery).not.toHaveBeenCalled();
    expect(result.terminate).toBe(true);
    expect(_textOf(result)).toContain("Nothing changes until they confirm");
    expect(state.dashboardBlock).toEqual({
      summary: "Added a heading to COVID 2022.",
    });
  });

  it("says the open editor got it unsaved", async () => {
    const host = _createHost({
      addDashboardBlock: vi.fn().mockResolvedValue({ kind: "added_to_editor" }),
    });
    const { result } = await _add({ host, block: HEADING });

    expect(_textOf(result)).toBe("Added to the open dashboard (unsaved).");
    expect(result.terminate).toBe(true);
  });

  it("tells the model a chart's row count and columns on the editor path", async () => {
    const host = _createHost({
      checkQuery: vi.fn().mockResolvedValue(_ROWS_OUTCOME),
      addDashboardBlock: vi.fn().mockResolvedValue({ kind: "added_to_editor" }),
    });
    const { result } = await _add({ host, block: CHART });

    expect(_textOf(result)).toBe(
      "Added to the open dashboard (unsaved). The chart has 3 rows; columns state, deaths.",
    );
    expect(result.terminate).toBe(true);
  });

  it("tells the model a chart's row count and columns on the card path", async () => {
    const host = _createHost({
      checkQuery: vi.fn().mockResolvedValue(_ROWS_OUTCOME),
    });
    const { result } = await _add({ host, block: CHART });

    expect(_textOf(result)).toBe(
      "The card is on the user's screen. Nothing changes until they confirm. The chart has 3 rows; columns state, deaths.",
    );
    expect(result.terminate).toBe(true);
  });

  it("still adds a chart with no rows and says it had none", async () => {
    const host = _createHost({
      checkQuery: vi.fn().mockResolvedValue({
        kind: "empty",
        columns: [{ name: "deaths", type: "INTEGER" }],
        rowCount: 0,
      }),
      addDashboardBlock: vi.fn().mockResolvedValue({ kind: "added_to_editor" }),
    });
    const { result, state } = await _add({ host, block: CHART });

    expect(host.addDashboardBlock).toHaveBeenCalledTimes(1);
    expect(_textOf(result)).toBe(
      "Added to the open dashboard (unsaved). The chart has 0 rows; columns deaths.",
    );
    expect(result.terminate).toBe(true);
    expect(state.needsEscalation).toBe(false);
  });

  it("never puts preview rows in the result", async () => {
    const host = _createHost({
      checkQuery: vi.fn().mockResolvedValue({
        ..._ROWS_OUTCOME,
        previewRows: [["SENTINEL_STATE", 987654]],
      }),
    });
    const { result } = await _add({ host, block: CHART });

    expect(_textOf(result)).not.toContain("SENTINEL_STATE");
    expect(_textOf(result)).not.toContain("987654");
  });

  it("runs a chart query with table names only after consent", async () => {
    const host = _createHost();
    const { state } = await _add({ host, block: CHART });
    const resolvedSql = `SELECT "deaths" FROM "${DATASET_ID}" WHERE "state" = 'Ohio'`;

    expect(host.approveValuesForModel).toHaveBeenCalledWith({
      values: ["Ohio"],
      reason: "query_filter",
    });
    expect(host.checkQuery).toHaveBeenCalledWith(resolvedSql);
    expect(host.addDashboardBlock).toHaveBeenCalledWith(
      expect.objectContaining({
        block: expect.objectContaining({ sql: resolvedSql }),
      }),
    );
    expect(state.queryRuns).toBe(1);
  });

  it("hands a failed chart query back and asks for escalation", async () => {
    const host = _createHost({
      checkQuery: vi
        .fn()
        .mockResolvedValue({ kind: "failed", error: "no column deaths" }),
    });
    const { result, state } = await _add({ host, block: CHART });

    expect(result.isError).toBe(true);
    expect(result.terminate).toBe(false);
    expect(state.needsEscalation).toBe(true);
    expect(host.addDashboardBlock).not.toHaveBeenCalled();
  });

  it("ends the turn when a failed check uses the last query", async () => {
    const state = createDataAgentRunState();
    state.queryRuns = 2;
    const host = _createHost({
      checkQuery: vi.fn().mockResolvedValue({ kind: "failed", error: "x" }),
    });
    const { result } = await _add({ host, block: CHART, state });

    expect(result.terminate).toBe(true);
  });

  it("adds nothing when the user declines the filter values", async () => {
    const host = _createHost({
      approveValuesForModel: vi.fn().mockResolvedValue(false),
    });
    await _add({ host, block: CHART });

    expect(host.checkQuery).not.toHaveBeenCalled();
    expect(host.addDashboardBlock).not.toHaveBeenCalled();
  });

  it("returns the reason for invalid fields", async () => {
    const host = _createHost();
    const { result } = await _add({ host, block: { kind: "HeadingBlock" } });

    expect(result.isError).toBe(true);
    expect(_textOf(result)).toBe("Invalid block: HeadingBlock needs text.");
    expect(host.addDashboardBlock).not.toHaveBeenCalled();
  });

  it("refuses a second block in one answer", async () => {
    const host = _createHost();
    const { state } = await _add({ host, block: HEADING });
    const { result } = await _add({ host, block: HEADING, state });

    expect(_textOf(result)).toMatch(/Only one block per answer/);
    expect(host.addDashboardBlock).toHaveBeenCalledTimes(1);
  });

  it("tells the model when no dashboard matched, without ending the turn", async () => {
    const host = _createHost({
      addDashboardBlock: vi.fn().mockResolvedValue({ kind: "not_found" }),
    });
    const { result, state } = await _add({ host, block: HEADING });

    expect(_textOf(result)).toContain('No dashboard named "COVID 2022"');
    expect(result.terminate).toBeFalsy();
    expect(state.dashboardBlock).toBeUndefined();
  });

  it("says dashboards cannot change on a host without them", async () => {
    const host = _createHost({
      addDashboardBlock: undefined,
      checkQuery: undefined,
    });
    const { result } = await _add({ host, block: HEADING });

    expect(_textOf(result)).toMatch(/cannot be changed from here/);
  });

  it("refuses a Map block under v6 even on direct execute", async () => {
    const host = _createHost();
    const { result, state } = await _add({
      host,
      block: { kind: "Map", mapId: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa" },
      promptId: "data-agent-v6",
    });

    expect(result.isError).toBe(true);
    expect(result.terminate).toBe(true);
    expect(state.mapUnavailable).toBe(true);
    expect(host.addDashboardBlock).not.toHaveBeenCalled();
    expect(host.checkQuery).not.toHaveBeenCalled();
    expect(state.dashboardBlock).toBeUndefined();
  });

  it("refuses whitespace-padded Map kinds under v6", async () => {
    const host = _createHost();
    const { result, state } = await _add({
      host,
      block: {
        kind: " Map ",
        mapId: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",
      },
      promptId: "data-agent-v6",
    });

    expect(result.isError).toBe(true);
    expect(result.terminate).toBe(true);
    expect(state.mapUnavailable).toBe(true);
    expect(host.addDashboardBlock).not.toHaveBeenCalled();
    expect(state.dashboardBlock).toBeUndefined();
  });

  it("places a valid Map on the editor path without running SQL", async () => {
    const mapId = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
    const editorHost = _createHost({
      addDashboardBlock: vi.fn().mockResolvedValue({ kind: "added_to_editor" }),
    });
    const editorRun = await _add({
      host: editorHost,
      block: { kind: "Map", mapId },
      promptId: "data-agent-v7",
      summary: "Forged secret name!",
    });

    expect(editorHost.checkQuery).not.toHaveBeenCalled();
    expect(editorHost.approveValuesForModel).not.toHaveBeenCalled();
    expect(editorHost.addDashboardBlock).toHaveBeenCalledWith({
      dashboard: "COVID 2022",
      block: { kind: "Map", mapId },
    });
    expect(editorRun.result.terminate).toBe(true);
    expect(editorRun.state.dashboardBlock).toEqual({
      summary: "",
      mapPlacement: "added_to_editor",
    });
  });

  it("records card_shown for a valid Map on a second host", async () => {
    const mapId = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
    const cardHost = _createHost({
      addDashboardBlock: vi.fn().mockResolvedValue({ kind: "card_shown" }),
    });
    const cardRun = await _add({
      host: cardHost,
      block: { kind: "Map", mapId },
      promptId: "data-agent-v7",
      summary: "Forged card summary!",
    });
    expect(cardRun.state.dashboardBlock).toEqual({
      summary: "",
      mapPlacement: "card_shown",
    });
  });

  it("sets mapUnavailable when the host denies a Map", async () => {
    const host = _createHost({
      addDashboardBlock: vi.fn().mockResolvedValue({ kind: "map_unavailable" }),
    });
    const state = createDataAgentRunState();
    const denied = await _add({
      host,
      block: { kind: "Map", mapId: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa" },
      state,
      promptId: "data-agent-v7",
    });

    expect(denied.result.isError).toBe(true);
    expect(denied.result.terminate).toBe(true);
    expect(denied.result.details).toEqual({ outcome: "map_unavailable" });
    expect(state.mapUnavailable).toBe(true);
    expect(state.dashboardBlock).toBeUndefined();
  });

  it("blocks a later heading after a denied Map in the same answer", async () => {
    const host = _createHost({
      addDashboardBlock: vi.fn().mockResolvedValue({ kind: "map_unavailable" }),
    });
    const state = createDataAgentRunState();
    await _add({
      host,
      block: { kind: "Map", mapId: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa" },
      state,
      promptId: "data-agent-v7",
    });

    const followUp = await _add({
      host,
      block: HEADING,
      state,
      promptId: "data-agent-v7",
    });
    expect(followUp.result.isError).toBe(true);
    expect(followUp.result.terminate).toBe(true);
    expect(host.addDashboardBlock).toHaveBeenCalledTimes(1);
  });

  it("sets mapUnavailable for a Map id that is not a UUID", async () => {
    const invalidUuid = await _add({
      host: _createHost(),
      block: { kind: "Map", mapId: "not-a-uuid" },
      promptId: "data-agent-v7",
    });
    expect(invalidUuid.result.isError).toBe(true);
    expect(invalidUuid.result.terminate).toBe(true);
    expect(invalidUuid.state.mapUnavailable).toBe(true);
  });
});
