import { match } from "ts-pattern";
import { DashboardBlockFields } from "$/agent/dashboardBlocks/DashboardBlockFields";
import {
  ADD_DASHBOARD_BLOCK_TOOL,
  ADD_DASHBOARD_BLOCK_TOOL_V7,
  DATA_AGENT_PROMPT_ID,
  SAVED_MAP_PROMPT_IDS,
} from "$/agent/dataAgent/dataAgentTools";
import { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias";
import { approveQueryFilter } from "@/lib/agent/dataAgent/createDataAgentTools/checkCountedLabels/approveQueryFilter";
import {
  MAX_QUERY_RUNS_PER_ANSWER,
  describeQueryShape,
} from "@/lib/agent/dataAgent/createDataAgentTools/runQueryTool";
import { createStoppableHost } from "@/lib/agent/dataAgent/createStoppableHost/createStoppableHost";
import { sanitizeQueryError } from "@/lib/agent/dataAgent/sanitizeQueryError/sanitizeQueryError";
import type { DataAgentPromptId } from "$/agent/dataAgent/dataAgentTools";
import type { ChatGeneratedDashboardBlock } from "$/types/chat.types";
import type { QueryLabelUse } from "@/lib/agent/dataAgent/createDataAgentTools/checkCountedLabels/approveQueryFilter";
import type { QueryToolContext } from "@/lib/agent/dataAgent/createDataAgentTools/runQueryTool";
import type {
  DataAgentDashboardBlockOutcome,
  DataAgentHost,
} from "@/lib/agent/dataAgent/DataAgentHost";
import type { AgentTool, AgentToolResult } from "@earendil-works/pi-agent-core";

type DashboardToolResult = AgentToolResult<{ outcome: string }>;

/**
 * What running a chart's query showed: its shape (row count and column
 * names) for the model to read back, and the shared labels it uses.
 */
type ChartRun = { shape: string; labelUse: QueryLabelUse };

/** The block to add, or the result that stops it. */
type CheckedBlock =
  | { block: ChatGeneratedDashboardBlock; chartRun?: ChartRun }
  | { result: DashboardToolResult };

function _reply({
  text,
  outcome,
  flags = {},
}: Readonly<{
  text: string;
  outcome: string;
  flags?: Readonly<{ isError?: boolean; terminate?: boolean }>;
}>): DashboardToolResult {
  return {
    content: [{ type: "text", text }],
    details: { outcome },
    ...flags,
  };
}

/**
 * Resolves a chart's aliases to table names, checks its filter as `run_query`
 * does, and runs it on the device. A failed query goes back to the model and
 * asks for escalation.
 */
async function _checkChart({
  context,
  block,
  checkQuery,
}: Readonly<{
  context: QueryToolContext;
  block: Extract<ChatGeneratedDashboardBlock, { kind: "DataViz" }>;
  checkQuery: NonNullable<DataAgentHost["checkQuery"]>;
}>): Promise<CheckedBlock> {
  const { host, state } = context;
  const sql = SqlTableAlias.applyToSql(block.sql, context.aliases);
  const approval = await approveQueryFilter({
    sql,
    host,
    state,
    declinedText:
      "The user declined the filter values in this chart's query. Tell them they can add it from the Data Explorer instead.",
  });
  if (approval.kind === "stopped") {
    return { result: _reply(approval) };
  }
  state.queryRuns += 1;
  const outcome = await checkQuery(sql);
  if (outcome.kind !== "failed") {
    return {
      block: { ...block, sql },
      chartRun: {
        shape: describeQueryShape(outcome.columns, outcome.rowCount),
        labelUse: approval.labelUse,
      },
    };
  }
  state.needsEscalation = true;
  return {
    result: _reply({
      text: `The chart's query failed (${sanitizeQueryError(outcome.error)}). Fix the SQL and call add_dashboard_block again.`,
      outcome: "failed",
      flags: {
        isError: true,
        terminate: state.queryRuns >= MAX_QUERY_RUNS_PER_ANSWER,
      },
    }),
  };
}

/**
 * What the model reads once a block is placed. A chart adds the shape of
 * its result, so a chart with no rows reads as "0 rows".
 */
function _describePlacement({
  kind,
  shape,
}: Readonly<{
  kind: "added_to_editor" | "card_shown";
  shape: string | undefined;
}>): string {
  const placement =
    kind === "added_to_editor"
      ? "Added to the open dashboard (unsaved)."
      : "The card is on the user's screen. Nothing changes until they confirm.";
  return shape ? `${placement} The chart has ${shape}.` : placement;
}

type ToToolResultOptions = {
  outcome: DataAgentDashboardBlockOutcome;
  params: Readonly<{ dashboard: string; summary: string }>;
  blockKind: ChatGeneratedDashboardBlock["kind"];
  context: QueryToolContext;
  chartRun?: ChartRun;
};

function _toErrorOrStaleToolResult(options: {
  outcome: Extract<
    DataAgentDashboardBlockOutcome,
    { kind: "map_unavailable" | "network_error" | "stale" }
  >;
  blockKind: ChatGeneratedDashboardBlock["kind"];
  state: QueryToolContext["state"];
}): DashboardToolResult {
  const { outcome, blockKind, state } = options;
  state.shouldEndRun = true;
  if (outcome.kind === "stale") {
    state.isStaleRun = true;
    return _reply({
      text: "",
      outcome: outcome.kind,
      flags: { terminate: true },
    });
  }
  if (outcome.kind === "network_error") {
    if (blockKind === "Map") {
      state.mapNetworkError = true;
    }
    return _reply({
      text: "Could not verify map or dashboard access right now due to a connection error. Tell the user to check their connection and try again.",
      outcome: outcome.kind,
      flags: { isError: true, terminate: true },
    });
  }
  state.mapUnavailable = true;
  return _reply({
    text: "That map is no longer available in this workspace. Tell the user.",
    outcome: outcome.kind,
    flags: { isError: true, terminate: true },
  });
}

type ToPlacedToolResultOptions = Omit<ToToolResultOptions, "outcome"> & {
  placed: Extract<
    DataAgentDashboardBlockOutcome,
    { kind: "added_to_editor" | "card_shown" }
  >;
};

function _toPlacedToolResult({
  placed,
  params,
  blockKind,
  context,
  chartRun,
}: Readonly<ToPlacedToolResultOptions>): DashboardToolResult {
  const labelUse = chartRun?.labelUse;
  context.state.shouldEndRun = true;
  context.state.dashboardBlock =
    blockKind === "Map"
      ? { summary: "", mapPlacement: placed.kind }
      : { summary: params.summary, countedColumns: labelUse?.countedColumns };
  context.state.unreadLabelUse = labelUse?.unreadLabels;
  return _reply({
    text: _describePlacement({ kind: placed.kind, shape: chartRun?.shape }),
    outcome: placed.kind,
    flags: { terminate: true },
  });
}

/** What the model reads once the host has placed the block, or could not. */
function _toToolResult({
  outcome,
  ...call
}: Readonly<ToToolResultOptions>): DashboardToolResult {
  const { params, blockKind, context } = call;
  return match(outcome)
    .with({ kind: "added_to_editor" }, { kind: "card_shown" }, (placed) => {
      return _toPlacedToolResult({ placed, ...call });
    })
    .with({ kind: "no_current" }, (missing) => {
      return _reply({
        text: "No dashboard is on this page. Ask the user which dashboard they mean.",
        outcome: missing.kind,
      });
    })
    .with({ kind: "not_found" }, (missing) => {
      return _reply({
        text: `No dashboard named "${params.dashboard}" that the user can edit. Tell the user, and ask which dashboard they mean.`,
        outcome: missing.kind,
      });
    })
    .with(
      { kind: "map_unavailable" },
      { kind: "network_error" },
      { kind: "stale" },
      (failed) => {
        return _toErrorOrStaleToolResult({
          outcome: failed,
          blockKind,
          state: context.state,
        });
      },
    )
    .exhaustive();
}

function _rejectUnsupportedMap(state: QueryToolContext["state"]): {
  result: DashboardToolResult;
} {
  state.mapUnavailable = true;
  state.shouldEndRun = true;
  return {
    result: _reply({
      text: "Invalid block: Map is not supported by this version.",
      outcome: "invalid",
      flags: { isError: true, terminate: true },
    }),
  };
}

function _parseToolBlock({
  rawBlock,
  supportsMap,
  state,
}: Readonly<{
  rawBlock: unknown;
  supportsMap: boolean;
  state: QueryToolContext["state"];
}>): { block: ChatGeneratedDashboardBlock } | { result: DashboardToolResult } {
  const isMapAttempt = DashboardBlockFields.isMapDashboardBlockInput(rawBlock);
  if (isMapAttempt && !supportsMap) {
    return _rejectUnsupportedMap(state);
  }
  const parsed = DashboardBlockFields.parseDashboardBlockFields(rawBlock);
  if (parsed.kind === "invalid") {
    if (isMapAttempt) {
      state.mapUnavailable = true;
      state.shouldEndRun = true;
    }
    return {
      result: _reply({
        text: `Invalid block: ${parsed.reason}`,
        outcome: "invalid",
        flags: { isError: true, ...(isMapAttempt ? { terminate: true } : {}) },
      }),
    };
  }
  if (parsed.block.kind === "Map" && !supportsMap) {
    return _rejectUnsupportedMap(state);
  }
  return { block: parsed.block };
}

type AddDashboardBlockToolSpec =
  | typeof ADD_DASHBOARD_BLOCK_TOOL
  | typeof ADD_DASHBOARD_BLOCK_TOOL_V7;

function _checkDashboardToolPreconditions(
  context: QueryToolContext,
): DashboardToolResult | undefined {
  if (context.state.isStaleRun) {
    return _reply({
      text: "",
      outcome: "stale",
      flags: { terminate: true },
    });
  }
  if (context.state.mapNetworkError) {
    return _reply({
      text: "Could not verify map or dashboard access right now due to a connection error. Tell the user to check their connection and try again.",
      outcome: "network_error",
      flags: { isError: true, terminate: true },
    });
  }
  if (!context.host.addDashboardBlock || !context.host.checkQuery) {
    return _reply({
      text: "Dashboards cannot be changed from here. Tell the user.",
      outcome: "unavailable",
    });
  }
  if (context.state.mapUnavailable) {
    return _reply({
      text: "That map is no longer available in this workspace. Tell the user.",
      outcome: "map_unavailable",
      flags: { isError: true, terminate: true },
    });
  }
  if (context.state.dashboardBlock) {
    return _reply({
      text: "Only one block per answer. Tell the user what else you would add.",
      outcome: "second_block",
    });
  }
  return undefined;
}

async function _executeAddDashboardBlock({
  context,
  params,
  supportsMap,
}: Readonly<{
  context: QueryToolContext;
  params: Readonly<{ dashboard: string; block: unknown; summary: string }>;
  supportsMap: boolean;
}>): Promise<DashboardToolResult> {
  const blocked = _checkDashboardToolPreconditions(context);
  if (blocked) {
    return blocked;
  }
  const parsed = _parseToolBlock({
    rawBlock: params.block,
    supportsMap,
    state: context.state,
  });
  if ("result" in parsed) {
    return parsed.result;
  }
  const checked: CheckedBlock =
    parsed.block.kind === "DataViz"
      ? await _checkChart({
          context,
          block: parsed.block,
          checkQuery: context.host.checkQuery!,
        })
      : { block: parsed.block };
  if ("result" in checked) {
    return checked.result;
  }
  const outcome = await context.host.addDashboardBlock!({
    dashboard: params.dashboard,
    block: checked.block,
  });
  return _toToolResult({
    outcome,
    params,
    blockKind: checked.block.kind,
    context,
    chartRun: checked.chartRun,
  });
}

/**
 * Builds the dashboard-block tool for one data-agent answer. Called by
 * `createDataAgentToolList`.
 */
export function createAddDashboardBlockTool(
  options: Readonly<{
    context: QueryToolContext;
    promptId?: DataAgentPromptId;
  }>,
): AgentTool<AddDashboardBlockToolSpec["parameters"]> {
  const { context, promptId = DATA_AGENT_PROMPT_ID } = options;
  const supportsMap = SAVED_MAP_PROMPT_IDS.includes(promptId);
  const toolSpec: AddDashboardBlockToolSpec = supportsMap
    ? ADD_DASHBOARD_BLOCK_TOOL_V7
    : ADD_DASHBOARD_BLOCK_TOOL;
  return {
    ...toolSpec,
    executionMode: "sequential",
    execute: async (_toolCallId, params, signal) => {
      const host = createStoppableHost({ host: context.host, signal });
      return _executeAddDashboardBlock({
        context: { ...context, host },
        params,
        supportsMap,
      });
    },
  };
}
