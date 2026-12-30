import { parseChatTitle } from "$/agent/dashboardBlocks/dashboardEditFieldHelpers";
import { RENAME_DASHBOARD_TOOL } from "$/agent/dataAgent/dashboardAgentTools";
import { createDashboardToolReply } from "@/lib/agent/dataAgent/createDataAgentTools/createDashboardToolReply";
import { createStoppableHost } from "@/lib/agent/dataAgent/createStoppableHost/createStoppableHost";
import type { DashboardToolResult } from "@/lib/agent/dataAgent/createDataAgentTools/createDashboardToolReply";
import type { QueryToolContext } from "@/lib/agent/dataAgent/createDataAgentTools/runQueryTool";
import type { DataAgentDashboardRenameOutcome } from "@/lib/agent/dataAgent/DataAgentHost";
import type { AgentTool } from "@earendil-works/pi-agent-core";

type FinalRenameOutcome = Extract<
  DataAgentDashboardRenameOutcome,
  { kind: "added_to_editor" | "card_shown" | "unchanged" | "stale" }
>;

const FINAL_RENAME_TEXT: Record<FinalRenameOutcome["kind"], string> = {
  added_to_editor: "Renamed the open dashboard (unsaved).",
  card_shown:
    "The rename card is on the user's screen. Nothing changes until they confirm.",
  unchanged: "The dashboard already has that title.",
  stale: "The dashboard view changed before the rename could be applied.",
};

/** Records a rename that ends the answer, whether or not it was applied. */
function _toFinalRenameResult(
  options: Readonly<{
    outcome: FinalRenameOutcome;
    title: string;
    state: QueryToolContext["state"];
  }>,
): DashboardToolResult {
  const { outcome, title, state } = options;
  state.hasTerminatedTurn = true;
  state.dashboardAction = { kind: "rename", outcome, title };
  return createDashboardToolReply({
    text: FINAL_RENAME_TEXT[outcome.kind],
    outcome: outcome.kind,
    flags: { terminate: true },
  });
}

function _toRenameResult(
  options: Readonly<{
    outcome: DataAgentDashboardRenameOutcome;
    dashboard: string;
    title: string;
    context: QueryToolContext;
  }>,
): DashboardToolResult {
  const { outcome, dashboard, title, context } = options;
  if (
    outcome.kind === "added_to_editor" ||
    outcome.kind === "card_shown" ||
    outcome.kind === "unchanged" ||
    outcome.kind === "stale"
  ) {
    return _toFinalRenameResult({ outcome, title, state: context.state });
  }
  const textByKind = {
    open_dashboard: "Ask the user to open that dashboard first to rename it.",
    no_current:
      "No dashboard is on this page. Ask the user which dashboard they mean.",
    not_found: `No dashboard named "${dashboard}" that the user can edit. Tell the user, and ask which dashboard they mean.`,
    unavailable:
      "That dashboard is currently unavailable to edit. Tell the user.",
    invalid: "The dashboard title contained invalid or unresolved values.",
    network_error:
      "Could not check dashboard access right now due to a connection error. Tell the user to check their connection and try again.",
  } as const;
  return createDashboardToolReply({
    text: textByKind[outcome.kind],
    outcome: outcome.kind,
    flags:
      outcome.kind === "invalid" || outcome.kind === "network_error"
        ? { isError: true }
        : {},
  });
}

async function _executeRenameDashboard(options: {
  context: QueryToolContext;
  params: Readonly<{ dashboard: string; title: string }>;
}): Promise<DashboardToolResult> {
  const { context, params } = options;
  if (context.state.dashboardAction || context.state.dashboardBlock) {
    context.state.skippedDashboardAction = "rename";
    return createDashboardToolReply({
      text: "Only one dashboard edit can be applied per answer.",
      outcome: "already_applied",
      flags: { isError: true, terminate: true },
    });
  }
  if (context.state.hasTerminatedTurn) {
    context.state.skippedDashboardAction = "rename";
    return createDashboardToolReply({
      text: "This turn has already completed an action.",
      outcome: "already_terminated",
      flags: { terminate: true },
    });
  }
  const placeholderSafe = params.title.replace(/<value [1-9]\d*>/g, "v");
  if (!parseChatTitle(placeholderSafe)) {
    return createDashboardToolReply({
      text: "The title must be a non-empty single-line string of at most 200 characters.",
      outcome: "invalid",
      flags: { isError: true },
    });
  }
  const parsedTitle = params.title.trim();
  const { renameDashboard } = context.host;
  if (!renameDashboard) {
    return createDashboardToolReply({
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
    execute: (_toolCallId, params, signal) => {
      const host = createStoppableHost({ host: context.host, signal });
      return _executeRenameDashboard({ context: { ...context, host }, params });
    },
  };
}
