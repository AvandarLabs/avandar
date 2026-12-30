import { parseChatTitle } from "$/agent/dashboardBlocks/dashboardEditFieldHelpers";
import { RENAME_DASHBOARD_TOOL } from "$/agent/dataAgent/dataAgentTools";
import type { QueryToolContext } from "@/lib/agent/dataAgent/createDataAgentTools/runQueryTool";
import type { DataAgentDashboardBlockOutcome } from "@/lib/agent/dataAgent/DataAgentHost";
import type { AgentTool, AgentToolResult } from "@earendil-works/pi-agent-core";

type RenameToolResult = AgentToolResult<{ outcome: string }>;

function _reply({
  text,
  outcome,
  flags = {},
}: Readonly<{
  text: string;
  outcome: string;
  flags?: Readonly<{ isError?: boolean; terminate?: boolean }>;
}>): RenameToolResult {
  return {
    content: [{ type: "text", text }],
    details: { outcome },
    ...flags,
  };
}

function _toRenameResult(options: {
  outcome: DataAgentDashboardBlockOutcome;
  dashboard: string;
  title: string;
  context: QueryToolContext;
}): RenameToolResult {
  const { outcome, dashboard, title, context } = options;
  if (
    outcome.kind === "added_to_editor" ||
    outcome.kind === "card_shown" ||
    outcome.kind === "unchanged" ||
    outcome.kind === "stale"
  ) {
    context.state.hasTerminatedTurn = true;
    context.state.dashboardAction = { kind: "rename", outcome, title };
    const textByKind = {
      added_to_editor: "Renamed the open dashboard (unsaved).",
      card_shown:
        "The rename card is on the user's screen. Nothing changes until they confirm.",
      unchanged: "The dashboard already has that title.",
      stale: "The dashboard view changed before the rename could be applied.",
    } as const;
    return _reply({
      text: textByKind[outcome.kind],
      outcome: outcome.kind,
      flags: { terminate: true },
    });
  }
  const textByKind = {
    open_dashboard: "Ask the user to open that dashboard first to rename it.",
    no_current:
      "No dashboard is on this page. Ask the user which dashboard they mean.",
    not_found: `No dashboard named "${dashboard}" that the user can edit. Tell the user, and ask which dashboard they mean.`,
    unavailable:
      "That dashboard is currently unavailable to edit. Tell the user.",
    invalid: "The dashboard title contained invalid or unresolved values.",
  } as const;
  return _reply({
    text: textByKind[outcome.kind],
    outcome: outcome.kind,
    flags: outcome.kind === "invalid" ? { isError: true } : {},
  });
}

async function _executeRenameDashboard(options: {
  context: QueryToolContext;
  params: Readonly<{ dashboard: string; title: string }>;
}): Promise<RenameToolResult> {
  const { context, params } = options;
  if (context.state.dashboardAction || context.state.dashboardBlock) {
    context.state.skippedDashboardAction = "rename";
    return _reply({
      text: "Only one dashboard edit can be applied per answer.",
      outcome: "already_applied",
      flags: { isError: true, terminate: true },
    });
  }
  if (context.state.hasTerminatedTurn) {
    context.state.skippedDashboardAction = "rename";
    return _reply({
      text: "This turn has already completed an action.",
      outcome: "already_terminated",
      flags: { terminate: true },
    });
  }
  const placeholderSafe = params.title.replace(/<value [1-9]\d*>/g, "v");
  if (!parseChatTitle(placeholderSafe)) {
    return _reply({
      text: "The title must be a non-empty single-line string of at most 200 characters.",
      outcome: "invalid",
      flags: { isError: true },
    });
  }
  const parsedTitle = params.title.trim();
  const { renameDashboard } = context.host;
  if (!renameDashboard) {
    return _reply({
      text: "Renaming dashboards is not available right now.",
      outcome: "unavailable",
    });
  }
  const { dashboard } = params;
  const outcome = await renameDashboard({ dashboard, title: parsedTitle });
  return _toRenameResult({ outcome, dashboard, title: parsedTitle, context });
}

/**
 * The tool that renames one dashboard's title: unsaved in the open editor, or
 * via a confirmation card for another dashboard. One dashboard edit per answer.
 */
export function createRenameDashboardTool(
  context: QueryToolContext,
): AgentTool<typeof RENAME_DASHBOARD_TOOL.parameters> {
  return {
    ...RENAME_DASHBOARD_TOOL,
    executionMode: "sequential",
    execute: (_toolCallId, params) => {
      return _executeRenameDashboard({ context, params });
    },
  };
}
