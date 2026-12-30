import { DashboardBlockFields } from "$/agent/dashboardBlocks/DashboardBlockFields";
import {
  ADD_DASHBOARD_BLOCK_TOOL,
  ADD_DASHBOARD_BLOCK_TOOL_V7,
  ADD_DASHBOARD_BLOCK_TOOL_V8,
  ADD_DASHBOARD_BLOCK_TOOL_V9,
} from "$/agent/dataAgent/dashboardAgentTools";
import {
  DASHBOARD_MAP_PROMPT_IDS,
  DATA_AGENT_PROMPT_ID,
} from "$/agent/dataAgent/dataAgentTools";
import { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias";
import { extractSingleQuotedSqlLiterals } from "@/components/privacy/privacy-helpers/generatedSqlAssumptions/generatedSqlAssumptions";
import {
  createFailedEditReply,
  makeToolResultFromBlockOutcome,
} from "@/lib/agent/dataAgent/createDataAgentTools/createAddDashboardBlockTool/blockToolResultHelpers";
import { createDashboardToolReply } from "@/lib/agent/dataAgent/createDataAgentTools/createDashboardToolReply";
import {
  MAX_QUERY_RUNS_PER_ANSWER,
  describeQueryShape,
} from "@/lib/agent/dataAgent/createDataAgentTools/runQueryTool";
import { createStoppableHost } from "@/lib/agent/dataAgent/createStoppableHost/createStoppableHost";
import { sanitizeQueryError } from "@/lib/agent/dataAgent/sanitizeQueryError/sanitizeQueryError";
import type { DataAgentPromptId } from "$/agent/dataAgent/dataAgentTools";
import type { ChatGeneratedDashboardBlock } from "$/types/chat.types";
import type { DashboardToolResult } from "@/lib/agent/dataAgent/createDataAgentTools/createDashboardToolReply";
import type { QueryToolContext } from "@/lib/agent/dataAgent/createDataAgentTools/runQueryTool";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";
import type { AgentTool } from "@earendil-works/pi-agent-core";

/**
 * The block to add, or the result that stops it. A chart that ran carries
 * its shape (row count and column names) for the model to read back.
 */
type CheckedBlock =
  | { block: ChatGeneratedDashboardBlock; shape?: string }
  | { result: DashboardToolResult };

/**
 * Resolves a chart's aliases to table names, asks consent for its filter
 * values as `run_query` does, and runs it on the device. A failed query
 * goes back to the model and asks for escalation.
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
  const isApproved = await host.approveValuesForModel({
    values: extractSingleQuotedSqlLiterals(sql),
    reason: "query_filter",
  });
  if (!isApproved) {
    return {
      result: createDashboardToolReply({
        text: "The user declined the filter values in this chart's query. Tell them they can add it from the Data Explorer instead.",
        outcome: "declined",
      }),
    };
  }
  state.queryRuns += 1;
  const outcome = await checkQuery(sql);
  if (outcome.kind !== "failed") {
    return {
      block: { ...block, sql },
      shape: describeQueryShape(outcome.columns, outcome.rowCount),
    };
  }
  state.needsEscalation = true;
  const hitCap = state.queryRuns >= MAX_QUERY_RUNS_PER_ANSWER;
  if (hitCap) {
    state.dashboardChartFailedAtCap = true;
  }
  state.hasTerminatedTurn = state.hasTerminatedTurn || hitCap;
  return {
    result: createDashboardToolReply({
      text: `The chart's query failed (${sanitizeQueryError(outcome.error)}). Fix the SQL and call add_dashboard_block again.`,
      outcome: "failed",
      flags: { isError: true, terminate: hitCap },
    }),
  };
}

function _rejectUnsupportedMap(state: QueryToolContext["state"]): {
  result: DashboardToolResult;
} {
  state.mapUnavailable = true;
  state.shouldEndRun = true;
  return {
    result: createDashboardToolReply({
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
      result: createDashboardToolReply({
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
  | typeof ADD_DASHBOARD_BLOCK_TOOL_V7
  | typeof ADD_DASHBOARD_BLOCK_TOOL_V8
  | typeof ADD_DASHBOARD_BLOCK_TOOL_V9;

/**
 * The tool each prompt version serves. The one version missing here that
 * adds blocks, v6, serves `ADD_DASHBOARD_BLOCK_TOOL`.
 */
const ADD_DASHBOARD_BLOCK_TOOL_BY_PROMPT_ID: Partial<
  Record<DataAgentPromptId, AddDashboardBlockToolSpec>
> = {
  "data-agent-v7": ADD_DASHBOARD_BLOCK_TOOL_V7,
  "data-agent-v8": ADD_DASHBOARD_BLOCK_TOOL_V8,
  "data-agent-v9": ADD_DASHBOARD_BLOCK_TOOL_V9,
};

/** The refusal when a dashboard edit already failed in this answer. */
function _checkEarlierFailure(
  state: QueryToolContext["state"],
): DashboardToolResult | undefined {
  if (state.isStaleRun) {
    return createFailedEditReply("stale");
  }
  if (state.mapNetworkError) {
    return createFailedEditReply("network_error");
  }
  return state.mapUnavailable
    ? createFailedEditReply("map_unavailable")
    : undefined;
}

/**
 * Returns the refusal to send the model when this turn cannot add a block:
 * an earlier edit failed, the host cannot edit dashboards, the answer
 * already has a dashboard edit, or the turn has already ended. Undefined
 * when `_executeAddDashboardBlock` may proceed.
 */
function _checkDashboardToolPreconditions(
  context: QueryToolContext,
): DashboardToolResult | undefined {
  const { host, state } = context;
  const earlierFailure = _checkEarlierFailure(state);
  if (earlierFailure) {
    return earlierFailure;
  }
  if (!host.addDashboardBlock || !host.checkQuery) {
    return createDashboardToolReply({
      text: "Dashboards cannot be changed from here. Tell the user.",
      outcome: "unavailable",
    });
  }
  if (state.dashboardBlock || state.dashboardAction) {
    state.skippedDashboardAction = "insert";
    return createDashboardToolReply({
      text: "Only one block per answer. Tell the user what else you would add.",
      outcome: "second_block",
      flags: { terminate: true },
    });
  }
  if (state.hasTerminatedTurn) {
    state.skippedDashboardAction = "insert";
    return createDashboardToolReply({
      text: "This turn has already completed an action.",
      outcome: "already_terminated",
      flags: { terminate: true },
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
  return makeToolResultFromBlockOutcome({
    outcome,
    params,
    blockKind: checked.block.kind,
    context,
    shape: checked.shape,
  });
}

/**
 * The tool that adds one block to a dashboard. Validates the block, checks a
 * chart's SQL on device, and delivers it unsaved or on a confirmation card.
 * Called by `createDataAgentToolList`.
 */
export function createAddDashboardBlockTool(
  options: Readonly<{
    context: QueryToolContext;
    promptId?: DataAgentPromptId;
  }>,
): AgentTool<AddDashboardBlockToolSpec["parameters"]> {
  const { context, promptId = DATA_AGENT_PROMPT_ID } = options;
  const supportsMap = DASHBOARD_MAP_PROMPT_IDS.includes(promptId);
  const toolSpec =
    ADD_DASHBOARD_BLOCK_TOOL_BY_PROMPT_ID[promptId] ?? ADD_DASHBOARD_BLOCK_TOOL;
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
