import { matchLiteral } from "@avandar/utils";
import { parseDashboardBlockFields } from "$/agent/dashboardBlocks/DashboardBlockFields";
import { ADD_DASHBOARD_BLOCK_V7_TOOL } from "$/agent/dataAgent/dataAgentTools";
import { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias";
import { extractSingleQuotedSqlLiterals } from "@/components/privacy/privacy-helpers/generatedSqlAssumptions/generatedSqlAssumptions";
import {
  MAX_QUERY_RUNS_PER_ANSWER,
  describeQueryShape,
} from "@/lib/agent/dataAgent/createDataAgentTools/runQueryTool";
import { sanitizeQueryError } from "@/lib/agent/dataAgent/sanitizeQueryError/sanitizeQueryError";
import type { ADD_DASHBOARD_BLOCK_TOOL } from "$/agent/dataAgent/dataAgentTools";
import type { ChatGeneratedDashboardBlock } from "$/types/chat.types";
import type { QueryToolContext } from "@/lib/agent/dataAgent/createDataAgentTools/runQueryTool";
import type {
  DataAgentDashboardBlockOutcome,
  DataAgentHost,
} from "@/lib/agent/dataAgent/DataAgentHost";
import type { AgentTool, AgentToolResult } from "@earendil-works/pi-agent-core";

type DashboardToolResult = AgentToolResult<{ outcome: string }>;

type ChartBlock = Extract<ChatGeneratedDashboardBlock, { kind: "DataViz" }>;

/**
 * The block to add, or the result that stops it. A chart that ran carries
 * its shape (row count and column names) for the model to read back.
 */
type CheckedBlock =
  | { block: ChatGeneratedDashboardBlock; shape?: string }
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
  block: ChartBlock;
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
      result: _reply({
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
    result: _reply({
      text: `The chart's query failed (${sanitizeQueryError(outcome.error)}). Fix the SQL and call add_dashboard_block again.`,
      outcome: "failed",
      flags: { isError: true, terminate: hitCap },
    }),
  };
}

/**
 * What the model reads once a block is placed. A chart adds the shape of
 * its result, so a chart with no rows reads as "0 rows".
 */
function _describePlacement({
  kind,
  fallback,
  shape,
}: Readonly<{
  kind: "added_to_editor" | "card_shown";
  fallback?: boolean;
  shape: string | undefined;
}>): string {
  const placement =
    kind === "added_to_editor"
      ? fallback
        ? "Could not find that anchor, so the block was appended at the bottom of the open dashboard (unsaved)."
        : "Added to the open dashboard (unsaved)."
      : "The card is on the user's screen. Nothing changes until they confirm.";
  return shape ? `${placement} The chart has ${shape}.` : placement;
}

type NonAppliedOutcome = Exclude<
  DataAgentDashboardBlockOutcome,
  { kind: "added_to_editor" } | { kind: "card_shown" }
>;

function _nonAppliedToolResult(options: {
  outcome: NonAppliedOutcome;
  dashboard: string;
}): DashboardToolResult {
  const { outcome, dashboard } = options;
  const textByKind: Record<NonAppliedOutcome["kind"], string> = {
    unchanged: "That block is already on the dashboard.",
    open_dashboard:
      "Ask the user to open that dashboard first to place a block relative to its content.",
    no_current:
      "No dashboard is on this page. Ask the user which dashboard they mean.",
    not_found: `No dashboard named "${dashboard}" that the user can edit. Tell the user, and ask which dashboard they mean.`,
    unavailable:
      "That dashboard is currently unavailable to edit. Tell the user.",
    invalid: "The dashboard edit contained invalid or unresolved values.",
    stale: "The dashboard view changed before the edit could be applied.",
  };
  const flags = matchLiteral(outcome.kind, {
    unchanged: { terminate: true },
    stale: { terminate: true },
    invalid: { isError: true },
    open_dashboard: {},
    no_current: {},
    not_found: {},
    unavailable: {},
  });
  return _reply({
    text: textByKind[outcome.kind],
    outcome: outcome.kind,
    flags,
  });
}

/** What the model reads once the host has placed the block, or could not. */
function _toToolResult({
  outcome,
  params,
  context,
  shape,
}: Readonly<{
  outcome: DataAgentDashboardBlockOutcome;
  params: Readonly<{ dashboard: string; summary: string }>;
  context: QueryToolContext;
  shape?: string;
}>): DashboardToolResult {
  if (outcome.kind === "added_to_editor" || outcome.kind === "card_shown") {
    context.state.hasTerminatedTurn = true;
    context.state.dashboardBlock = { summary: params.summary };
    context.state.dashboardAction = { kind: "insert", outcome };
    return _reply({
      text: _describePlacement({
        kind: outcome.kind,
        fallback: outcome.kind === "added_to_editor" ? outcome.fallback : false,
        shape,
      }),
      outcome: outcome.kind,
      flags: { terminate: true },
    });
  }
  if (outcome.kind === "unchanged" || outcome.kind === "stale") {
    context.state.hasTerminatedTurn = true;
    context.state.dashboardAction = { kind: "insert", outcome };
  }
  return _nonAppliedToolResult({ outcome, dashboard: params.dashboard });
}

type AddDashboardBlockToolSpec =
  | typeof ADD_DASHBOARD_BLOCK_TOOL
  | typeof ADD_DASHBOARD_BLOCK_V7_TOOL;

/**
 * Returns the refusal to send the model when this turn cannot add a block:
 * the host cannot edit dashboards, the answer already has a dashboard edit,
 * or the turn has already ended. Undefined when `_executeAddBlock` may
 * proceed.
 */
function _precheckAddBlock(
  context: QueryToolContext,
): DashboardToolResult | undefined {
  if (!context.host.addDashboardBlock || !context.host.checkQuery) {
    return _reply({
      text: "Dashboards cannot be changed from here. Tell the user.",
      outcome: "unavailable",
    });
  }
  if (context.state.dashboardBlock || context.state.dashboardAction) {
    context.state.skippedDashboardAction = "insert";
    return _reply({
      text: "Only one block per answer. Tell the user what else you would add.",
      outcome: "second_block",
      flags: { terminate: true },
    });
  }
  if (context.state.hasTerminatedTurn) {
    context.state.skippedDashboardAction = "insert";
    return _reply({
      text: "This turn has already completed an action.",
      outcome: "already_terminated",
      flags: { terminate: true },
    });
  }
  return undefined;
}

async function _executeAddBlock(options: {
  context: QueryToolContext;
  params: Readonly<{ dashboard: string; block: unknown; summary: string }>;
}): Promise<DashboardToolResult> {
  const { context, params } = options;
  const rejected = _precheckAddBlock(context);
  if (rejected) {
    return rejected;
  }
  const { addDashboardBlock, checkQuery } = context.host;
  if (!addDashboardBlock || !checkQuery) {
    return _reply({
      text: "Dashboards cannot be changed from here. Tell the user.",
      outcome: "unavailable",
    });
  }
  const parsed = parseDashboardBlockFields(params.block);
  if (parsed.kind === "invalid") {
    return _reply({
      text: `Invalid block: ${parsed.reason}`,
      outcome: "invalid",
      flags: { isError: true },
    });
  }
  const checked: CheckedBlock =
    parsed.block.kind === "DataViz"
      ? await _checkChart({ context, block: parsed.block, checkQuery })
      : { block: parsed.block };
  if ("result" in checked) {
    return checked.result;
  }
  const outcome = await addDashboardBlock({
    dashboard: params.dashboard,
    block: checked.block,
  });
  return _toToolResult({ outcome, params, context, shape: checked.shape });
}

/**
 * The tool that adds one block to a dashboard. Validates the block, checks a
 * chart's SQL on device, and delivers it unsaved or on a confirmation card.
 */
export function createAddDashboardBlockTool<
  Spec extends AddDashboardBlockToolSpec = typeof ADD_DASHBOARD_BLOCK_V7_TOOL,
>(
  context: QueryToolContext,
  toolSpec: Spec = ADD_DASHBOARD_BLOCK_V7_TOOL as Spec,
): AgentTool<Spec["parameters"]> {
  return {
    ...toolSpec,
    executionMode: "sequential",
    execute: (_toolCallId, params) => {
      return _executeAddBlock({ context, params });
    },
  };
}
