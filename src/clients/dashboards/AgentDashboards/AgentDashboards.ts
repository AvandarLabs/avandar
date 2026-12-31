import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { DashboardParsers } from "$/models/Dashboard/DashboardParsers/DashboardParsers";
import { DashboardClient } from "@/clients/dashboards/DashboardClient/DashboardClient";
import { countDashboardTiles } from "@/clients/dashboards/findDashboardTile/findDashboardTile";
import { updateDashboardRowIfUnchanged } from "@/clients/dashboards/updateDashboardRowIfUnchanged";
import { readChatMap } from "@/clients/maps/readChatMap/readChatMap";
import { UserClient } from "@/clients/UserClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { buildPendingDashboardBlock } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/buildPendingDashboardBlock";
import { inspectDocumentForMapCard } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/inspectDocumentForMapCardHelpers";
import { makeMapBlockIdFromCardId } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/makeMapBlockIdFromCardId";
import { makePendingMapBlockFromMapId } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/makePendingMapBlockFromMapId";
import { DashboardColumnBindingPreparation } from "@/views/DashboardApp/AvaPage/utils/DashboardColumnBindingPreparation/DashboardColumnBindingPreparation";
import { upgradeAvaPageData } from "@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatGeneratedDashboardBlock } from "$/types/chat.types";
import type { AgentDashboardCandidate } from "@/lib/agent/dataAgent/dashboards/resolveAgentDashboardTarget";
import type { AvaPageGenericData } from "@/views/DashboardApp/AvaPage/AvaPage.types";

/** How saving a block to a dashboard ended. */
export type AppendDashboardBlockResult =
  | { kind: "saved" }
  /** Another save changed the row twice in a row. Retrying may work. */
  | { kind: "stale" }
  /** The dashboard is gone, or the user can no longer edit it. */
  | { kind: "unavailable" }
  /** The referenced map is no longer readable in this workspace. */
  | { kind: "map_unavailable" }
  /** The request failed, most often for want of a connection. */
  | { kind: "failed" };

async function loadWorkspaceDashboardCandidates(
  workspaceId: string,
): Promise<AgentDashboardCandidate[]> {
  const dashboards = await DashboardClient.getAll({
    where: { workspace_id: { eq: workspaceId } },
  });
  return dashboards.map((dashboard) => {
    return {
      id: dashboard.id,
      name: dashboard.name,
      chartCount: countDashboardTiles(dashboard.config),
      updatedAt: dashboard.updatedAt,
    };
  });
}

function canEditDashboard(dashboardId: string): Promise<boolean> {
  return UserClient.canAccessResource({
    resourceType: "dashboard",
    resourceId: dashboardId,
    minRole: "editor",
  });
}

async function canEditWorkspaceDashboard(
  options: Readonly<{ workspaceId: string; dashboardId: string }>,
): Promise<boolean> {
  const [isEditable, dashboards] = await Promise.all([
    canEditDashboard(options.dashboardId),
    DashboardClient.getAll({
      where: {
        workspace_id: { eq: options.workspaceId },
        id: { eq: options.dashboardId },
      },
    }),
  ]);
  return (
    isEditable &&
    dashboards.some((dashboard) => {
      return (
        dashboard.id === options.dashboardId &&
        dashboard.workspaceId === options.workspaceId
      );
    })
  );
}

type AppendBlockOptions = {
  workspaceId: Workspace.Id;
  dashboardId: string;
  block: ChatGeneratedDashboardBlock;
  cardId?: string;
  isCurrent?: () => boolean;
};

async function _verifyMapAccess(
  options: Readonly<AppendBlockOptions>,
): Promise<AppendDashboardBlockResult | undefined> {
  if (options.block.kind !== "Map") {
    return undefined;
  }
  const mapResult = await readChatMap({
    workspaceId: options.workspaceId,
    mapId: options.block.mapId,
  });
  if (options.isCurrent && !options.isCurrent()) {
    return { kind: "stale" };
  }
  if (mapResult.kind === "network_error") {
    return { kind: "failed" };
  }
  return mapResult.kind === "ready" ? undefined : { kind: "map_unavailable" };
}

async function _appendedConfig(
  options: Readonly<{
    data: ReturnType<typeof upgradeAvaPageData>;
    block: ChatGeneratedDashboardBlock;
    workspaceId: Workspace.Id;
    stableMapBlockId?: string;
  }>,
): Promise<Dashboard.T["config"]> {
  const { data, block, workspaceId, stableMapBlockId } = options;
  const item =
    block.kind === "Map" && stableMapBlockId
      ? makePendingMapBlockFromMapId({
          mapId: block.mapId,
          blockId: stableMapBlockId,
        })
      : buildPendingDashboardBlock(block);
  const appended = {
    ...data,
    content: [...(data.content ?? []), item],
  };
  const prepared = await DashboardColumnBindingPreparation.prepareDocument({
    data: appended,
    auth: { auth: "workspace", workspaceId },
    queryClient: AvaQueryClient,
  });
  return prepared as Dashboard.T["config"];
}

/**
 * Returns a collision or replay result for a Map append, or undefined when
 * the save can continue. Called by `_trySave` before it writes.
 */
async function _scanBeforePrepare(
  options: Readonly<{
    append: AppendBlockOptions;
    data: ReturnType<typeof upgradeAvaPageData>;
    stableMapBlockId: string | undefined;
  }>,
): Promise<AppendDashboardBlockResult | undefined> {
  const { append, data, stableMapBlockId } = options;
  if (append.block.kind !== "Map" || !stableMapBlockId) {
    return undefined;
  }
  const match = inspectDocumentForMapCard({
    document: data,
    blockId: stableMapBlockId,
    mapId: append.block.mapId,
  });
  if (match === "collision") {
    return { kind: "unavailable" };
  }
  if (match === "already_saved") {
    return (await _verifyMapAccess(append)) ?? { kind: "saved" };
  }
  return undefined;
}

/**
 * Saves one confirmed block, or returns undefined when the dashboard changed
 * under the write. Called by `AgentDashboards.appendBlock`.
 */
async function _trySave(
  options: Readonly<{
    append: AppendBlockOptions;
    stableMapBlockId: string | undefined;
  }>,
): Promise<AppendDashboardBlockResult | undefined> {
  const { append, stableMapBlockId } = options;
  const dashboard = await DashboardClient.getById({
    id: append.dashboardId as Dashboard.Id,
  });
  if (!dashboard || dashboard.workspaceId !== append.workspaceId) {
    return { kind: "unavailable" };
  }
  const data = upgradeAvaPageData(dashboard.config as AvaPageGenericData);
  const scanOutcome = await _scanBeforePrepare({
    append,
    data,
    stableMapBlockId,
  });
  if (scanOutcome) {
    return scanOutcome;
  }
  const config = await _appendedConfig({
    data,
    block: append.block,
    workspaceId: append.workspaceId,
    stableMapBlockId,
  });
  if (append.isCurrent && !append.isCurrent()) {
    return { kind: "stale" };
  }
  const mapFailure = await _verifyMapAccess(append);
  if (mapFailure) {
    return mapFailure;
  }
  const updated = await updateDashboardRowIfUnchanged({
    dbClient: AvaSupabase.db(),
    dashboard,
    dbUpdate: DashboardParsers.fromModelUpdateToDBUpdate({ config }),
  });
  return updated ? { kind: "saved" } : undefined;
}

async function appendBlockToDashboard(
  options: Readonly<AppendBlockOptions>,
): Promise<AppendDashboardBlockResult> {
  try {
    if (options.isCurrent && !options.isCurrent()) {
      return { kind: "stale" };
    }
    let stableMapBlockId: string | undefined;
    if (options.block.kind === "Map" && options.cardId !== undefined) {
      stableMapBlockId = makeMapBlockIdFromCardId(options.cardId);
      if (!stableMapBlockId) {
        return { kind: "unavailable" };
      }
    }
    if (!(await canEditDashboard(options.dashboardId))) {
      return { kind: "unavailable" };
    }
    const saveParams = { append: options, stableMapBlockId };
    const result = (await _trySave(saveParams)) ?? (await _trySave(saveParams));
    if (result?.kind === "saved") {
      void AvaQueryClient.invalidateQueries({
        queryKey: DashboardClient.QueryKeys.getAll(),
      });
      void AvaQueryClient.invalidateQueries({
        queryKey: DashboardClient.QueryKeys.getById({
          id: options.dashboardId as Dashboard.Id,
        }),
      });
    }
    return result ?? { kind: "stale" };
  } catch {
    return { kind: "failed" };
  }
}

/**
 * Dashboard client helpers for agent card saves: candidate loading, edit
 * checks, and idempotent block appends. Use it when a chat card or hosted
 * turn must confirm a dashboard target and save a block.
 */
export const AgentDashboards = {
  /**
   * Every dashboard in the workspace, as candidates for the agent's name
   * match: id, name, chart count, and last save. The workspace filter is
   * load-bearing: without it, the select policy also returns public
   * dashboards of other workspaces.
   */
  loadWorkspaceDashboardCandidates,

  /** Whether the current user may edit the dashboard. */
  canEditDashboard,

  /**
   * Whether the dashboard belongs to `workspaceId` under caller RLS and the
   * caller holds editor access to it.
   */
  canEditWorkspaceDashboard,

  /**
   * Saves one block onto a dashboard and returns how that save ended.
   * Called by `confirmAgentDashboardCard`.
   */
  appendBlockToDashboard,
};
