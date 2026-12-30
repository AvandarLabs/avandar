import { AgentDashboards } from "@/clients/dashboards/AgentDashboards/AgentDashboards";
import { readChatMap } from "@/clients/maps/readChatMap/readChatMap";
import type { AgentDashboardCardStatus } from "@/components/ChatPanel/AgentDashboardCardStore/AgentDashboardCardStore";
import type { AgentDashboardEditProposal } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";

/** Why a card could not be confirmed. */
export type CardFailureReason = Extract<
  AgentDashboardCardStatus,
  { status: "failed" }
>["reason"];

async function _checkEditorPermission(
  canEdit: () => Promise<boolean>,
): Promise<"unavailable" | "network" | undefined> {
  try {
    return (await canEdit()) ? undefined : "unavailable";
  } catch {
    return "network";
  }
}

async function _checkMapAccess(options: {
  workspaceId: string;
  dashboardId: string;
  mapId: string;
}): Promise<CardFailureReason | undefined> {
  const { workspaceId, dashboardId, mapId } = options;
  const [mapResult, permissionFailure] = await Promise.all([
    readChatMap({ workspaceId, mapId }),
    _checkEditorPermission(() => {
      return AgentDashboards.canEditWorkspaceDashboard({
        workspaceId,
        dashboardId,
      });
    }),
  ]);
  if (mapResult.kind === "network_error") {
    return "network";
  }
  return mapResult.kind === "ready" ? permissionFailure : "map_unavailable";
}

/** The saved map a proposal places, or undefined for any other proposal. */
export function getProposedMapId(
  proposal: AgentDashboardEditProposal,
): string | undefined {
  return proposal.kind === "insert" && proposal.block.kind === "Map"
    ? proposal.block.mapId
    : undefined;
}

/**
 * Returns why a card's edit cannot go into the open editor, or undefined when
 * the user can still edit the dashboard. A map also needs the user to read it,
 * and the dashboard to be in this workspace. Called by
 * `confirmAgentDashboardCard`.
 */
export async function getEditorAccessFailure(
  options: Readonly<{
    workspaceId: string;
    dashboardId: string;
    mapId: string | undefined;
  }>,
): Promise<CardFailureReason | undefined> {
  const { workspaceId, dashboardId, mapId } = options;
  return mapId === undefined
    ? _checkEditorPermission(() => {
        return AgentDashboards.canEditDashboard(dashboardId);
      })
    : _checkMapAccess({ workspaceId, dashboardId, mapId });
}
