import { parseDashboardBlockFields } from "$/agent/dashboardBlocks/DashboardBlockFields";
import { ADD_DASHBOARD_BLOCK_TOOL } from "$/agent/dataAgent/dataAgentTools";
import { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias";
import { extractSingleQuotedSqlLiterals } from "@/components/privacy/privacy-helpers/generatedSqlAssumptions/generatedSqlAssumptions";
import {
  MAX_QUERY_RUNS_PER_ANSWER,
  describeQueryShape,
} from "@/lib/agent/dataAgent/createDataAgentTools/runQueryTool";
import { createStoppableHost } from "@/lib/agent/dataAgent/createStoppableHost/createStoppableHost";
import { sanitizeQueryError } from "@/lib/agent/dataAgent/sanitizeQueryError/sanitizeQueryError";
import type { ChatGeneratedDashboardBlock } from "$/types/chat.types";
import type { QueryToolContext } from "@/lib/agent/dataAgent/createDataAgentTools/runQueryTool";
import type {
  DataAgentDashboardBlockOutcome,
  DataAgentHost,
} from "@/lib/agent/dataAgent/DataAgentHost";
import type { AgentTool, AgentToolResult } from "@earendil-works/pi-agent-core";

type DashboardToolResult = AgentToolResult<{ outcome: string }>;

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
 * For chart blocks, resolves aliases, asks consent for filter values, and
 * runs the query on the device. A failed query asks for model escalation.
 */
async function _checkBlock(
  options: Readonly<{
    context: QueryToolContext;
    block: ChatGeneratedDashboardBlock;
    checkQuery: NonNullable<DataAgentHost["checkQuery"]>;
  }>,
): Promise<CheckedBlock> {
  const { context, block, checkQuery } = options;
  if (block.kind !== "DataViz") {
    return { block };
  }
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
  switch (outcome.kind) {
    case "added_to_editor":
    case "card_shown":
      context.state.dashboardBlock = { summary: params.summary };
      return _reply({
        text: _describePlacement({ kind: outcome.kind, shape }),
        outcome: outcome.kind,
        flags: { terminate: true },
      });
    case "no_current":
      return _reply({
        text: "No dashboard is on this page. Ask the user which dashboard they mean.",
        outcome: outcome.kind,
      });
    case "not_found":
      return _reply({
        text: `No dashboard named "${params.dashboard}" that the user can edit. Tell the user, and ask which dashboard they mean.`,
        outcome: outcome.kind,
      });
  }
}

/**
 * The tool that adds one block to a dashboard. It validates the block,
 * checks a chart's SQL on the device, and lets the host place it: unsaved
 * in the open editor, or on a card the user confirms. Either way the turn
 * ends and the tool's summary is the reply. One block per answer.
 */
export function createAddDashboardBlockTool(
  context: QueryToolContext,
): AgentTool<typeof ADD_DASHBOARD_BLOCK_TOOL.parameters> {
  return {
    ...ADD_DASHBOARD_BLOCK_TOOL,
    executionMode: "sequential",
    execute: async (_toolCallId, params, signal) => {
      const host = createStoppableHost({ host: context.host, signal });
      const { addDashboardBlock, checkQuery } = host;
      if (!addDashboardBlock || !checkQuery) {
        return _reply({
          text: "Dashboards cannot be changed from here. Tell the user.",
          outcome: "unavailable",
        });
      }
      if (context.state.dashboardBlock) {
        return _reply({
          text: "Only one block per answer. Tell the user what else you would add.",
          outcome: "second_block",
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
      const checked = await _checkBlock({
        context: { ...context, host },
        block: parsed.block,
        checkQuery,
      });
      if ("result" in checked) {
        return checked.result;
      }
      const outcome = await addDashboardBlock({
        dashboard: params.dashboard,
        block: checked.block,
      });
      return _toToolResult({ outcome, params, context, shape: checked.shape });
    },
  };
}
