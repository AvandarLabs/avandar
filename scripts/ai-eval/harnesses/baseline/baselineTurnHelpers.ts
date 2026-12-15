/** Helpers that apply baseline chat SQL and dashboard responses in evals. */

import { reviewGeneratedSqlAssumptions } from "@/components/privacy/privacy-helpers/generatedSqlAssumptions/generatedSqlAssumptions";
import { runEvalSql } from "../../runtime/runEvalSql";
import { getBaselineBlockOutcome } from "./baselinePageContext";
import type { EvalDatabase } from "../../runtime/EvalDatabase";
import type { EvalAnswer } from "../EvalHarness";
import type { BaselineThreadMessage } from "./baselineClarifications";
import type { BaselinePageContext } from "./baselinePageContext";
import type { DenoChatTurnResponse } from "./DenoChatTurnRunner";

/** Standard assistant fallback copy mirrored from the app's chat adapter. */
export const BASELINE_COPY = {
  /** Rows exposed by `BASELINE_COPY`. */
  rows: "I ran the query. Your results are ready.",
  /** Empty exposed by `BASELINE_COPY`. */
  empty: "I ran the query, but no data matched it.",
  /** Failed exposed by `BASELINE_COPY`. */
  failed: "I ran the query, but it failed.",
  /** Dashboard only exposed by `BASELINE_COPY`. */
  dashboardOnly:
    "I can only add that to a dashboard. Open a dashboard and ask me again there.",
};

type BaselineTurnTarget = {
  database: EvalDatabase;
  messages: BaselineThreadMessage[];
  context: BaselinePageContext;
};

function _buildThreadText(
  options: Readonly<{
    assistantText: string;
    outcome: "rows" | "empty" | "failed";
  }>,
): string {
  const { assistantText, outcome } = options;
  const prose = assistantText.replace(/```(?:sql)?[\s\S]*?```/gi, "").trim();
  if (prose.length === 0) {
    return BASELINE_COPY[outcome];
  }
  return outcome === "rows" ? prose : `${BASELINE_COPY[outcome]}\n\n${prose}`;
}

/**
 * Extracts the SQL query and optional visualization type a baseline chat
 * response applies to the explorer. Called by `BaselineHarness`.
 */
export function getAppliedBaselineSql(
  options: Readonly<{
    result: NonNullable<DenoChatTurnResponse["result"]>;
    context: BaselinePageContext;
  }>,
): { sql: string; vizType?: string } | undefined {
  const { result, context } = options;
  if (result.generatedSql?.sql) {
    return { sql: result.generatedSql.sql };
  }
  const block = result.dashboardBlock;
  if (
    block?.kind === "DataViz" &&
    getBaselineBlockOutcome(context, block).kind === "explorer_chart"
  ) {
    return { sql: block.sql, vizType: block.vizType };
  }
  return undefined;
}

/**
 * Applies a baseline response's dashboard block to the active eval state when
 * the block targets a dashboard editor or drop outcome. Returns true when the
 * turn is handled. Called by `BaselineHarness`.
 */
export async function applyBaselineDashboardBlock(
  options: Readonly<{
    state: BaselineTurnTarget;
    result: NonNullable<DenoChatTurnResponse["result"]>;
    answer: EvalAnswer;
  }>,
): Promise<boolean> {
  const { state, result, answer } = options;
  const block = result.dashboardBlock;
  if (!block) {
    return false;
  }
  const outcome = getBaselineBlockOutcome(state.context, block);
  if (outcome.kind === "explorer_chart" || outcome.kind === "dashboard_only") {
    return false;
  }
  state.messages.push({ role: "assistant", content: result.assistantText });
  answer.assistantText = result.assistantText;
  if (outcome.kind === "dropped") {
    answer.error = "Offered a dashboard block with no editor open";
    return true;
  }
  const sqlOutcome =
    block.kind === "DataViz"
      ? await runEvalSql(state.database, block.sql)
      : undefined;
  answer.dashboardWrites?.push({
    dashboardId: outcome.dashboardId,
    via: "editor",
    block,
    ...(sqlOutcome?.kind === "failed"
      ? { error: sqlOutcome.error }
      : sqlOutcome
        ? { result: sqlOutcome.result }
        : {}),
  });
  return true;
}

/** Inputs for executing a baseline SQL turn and updating answer state. */
export type ApplyBaselineSqlOptions = {
  state: BaselineTurnTarget;
  appliedSql: { sql: string; vizType?: string };
  assistantText: string;
  answer: EvalAnswer;
};

/**
 * Executes a baseline turn's SQL query against the eval database and updates
 * the conversation state and answer record. Called by `BaselineHarness`.
 */
export async function applyBaselineSql(
  options: Readonly<ApplyBaselineSqlOptions>,
): Promise<void> {
  const { state, appliedSql, assistantText, answer } = options;
  const review = reviewGeneratedSqlAssumptions({
    sql: appliedSql.sql,
    messages: state.messages,
  });
  answer.consentPrompts += review.needsApproval ? 1 : 0;
  const outcome = await runEvalSql(state.database, appliedSql.sql);
  const threadText = _buildThreadText({ assistantText, outcome: outcome.kind });
  state.messages.push({ role: "assistant", content: threadText });
  answer.assistantText = threadText;
  answer.finalSql = appliedSql.sql;
  answer.vizType = appliedSql.vizType;
  const isOnExplorer = state.context.app === "data-explorer";
  if (outcome.kind === "failed") {
    answer.error = outcome.error;
    if (isOnExplorer) {
      state.context = {
        app: "data-explorer",
        lastSql: appliedSql.sql,
        lastError: outcome.error,
      };
    }
    return;
  }
  answer.result = outcome.result;
  if (isOnExplorer) {
    state.context = {
      app: "data-explorer",
      lastSql: appliedSql.sql,
      lastResultColumns: outcome.result.columns.map((column) => {
        return { name: column.name, dataType: column.type };
      }),
    };
  }
}
