import { AgentDashboards } from "@/clients/dashboards/AgentDashboards/AgentDashboards";
import { readChatMap } from "@/clients/maps/readChatMap/readChatMap";
import { getDashboardTargetFromTurn } from "@/components/ChatPanel/useAvandarChatRuntime/dashboardBlocks/getDashboardTargetFromTurn";
import type { DataAgentTurnOptions } from "@/components/ChatPanel/useAvandarChatRuntime/dataAgentTurnHelpers/dataAgentConversation.types";
import type { AgentDashboardTarget } from "@/lib/agent/dataAgent/dashboards/getAgentDashboardTargetFromOptions";
import type { DataAgentDashboardBlockOutcome } from "@/lib/agent/dataAgent/DataAgentHost";

/** The dashboard an edit goes to, or why it has none. */
type EditTargetLookup =
  | { kind: "found"; target: AgentDashboardTarget }
  | { kind: "failed"; outcome: DataAgentDashboardBlockOutcome };

/**
 * The dashboard a saved map goes to. An open editor asked for as "current"
 * comes back without an access check, so it is checked here.
 */
async function _findMapTarget(
  options: Readonly<{ turn: DataAgentTurnOptions; requested: string }>,
): Promise<AgentDashboardTarget> {
  const { turn, requested } = options;
  const target = await getDashboardTargetFromTurn({
    turn,
    requested,
    isMap: true,
  });
  const isUncheckedEditor =
    target.kind === "editor" && requested.trim().toLowerCase() === "current";
  const canEdit =
    !isUncheckedEditor ||
    (await AgentDashboards.canEditWorkspaceDashboard({
      workspaceId: turn.workspaceId,
      dashboardId: target.dashboardId,
    }));
  return canEdit ? target : { kind: "no_current" };
}

/**
 * Checks that the user can still open the map while it looks up the
 * dashboard, so a map nobody can read is never placed.
 */
async function _lookUpMapEditTarget(
  options: Readonly<{
    turn: DataAgentTurnOptions;
    requested: string;
    mapId: string;
  }>,
): Promise<EditTargetLookup> {
  const { turn, requested, mapId } = options;
  if (turn.isOffline) {
    return { kind: "failed", outcome: { kind: "map_unavailable" } };
  }
  try {
    const [mapResult, target] = await Promise.all([
      readChatMap({ workspaceId: turn.workspaceId, mapId }),
      _findMapTarget({ turn, requested }),
    ]);
    if (mapResult.kind !== "ready") {
      return {
        kind: "failed",
        outcome: {
          kind:
            mapResult.kind === "network_error"
              ? "network_error"
              : "map_unavailable",
        },
      };
    }
    // The editor can move to another dashboard while the map loads.
    const isEditorGone =
      target.kind === "editor" &&
      turn.dashboardEditor?.getState().activeDashboardId !== target.dashboardId;
    return {
      kind: "found",
      target: isEditorGone ? { kind: "no_current" } : target,
    };
  } catch {
    return { kind: "failed", outcome: { kind: "network_error" } };
  }
}

/**
 * Finds the dashboard an edit goes to. An edit that places a saved map also
 * needs the user to be able to open the map. Called by the functions that add
 * blocks to dashboards and rename them.
 */
export async function lookUpEditTarget(
  options: Readonly<{
    turn: DataAgentTurnOptions;
    /** The dashboard's name as the model wrote it, or "current". */
    requested: string;
    mapId: string | undefined;
  }>,
): Promise<EditTargetLookup> {
  const { turn, requested, mapId } = options;
  if (mapId !== undefined) {
    return _lookUpMapEditTarget({ turn, requested, mapId });
  }
  try {
    const target = await getDashboardTargetFromTurn({ turn, requested });
    return { kind: "found", target };
  } catch {
    return { kind: "failed", outcome: { kind: "unavailable" } };
  }
}
