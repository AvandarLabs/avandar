import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { DashboardParsers } from "$/models/Dashboard/DashboardParsers";
import { DashboardClient } from "@/clients/dashboards/DashboardClient/DashboardClient";
import { countDashboardTiles } from "@/clients/dashboards/findDashboardTile/findDashboardTile";
import { updateDashboardRowIfUnchanged } from "@/clients/dashboards/updateDashboardRowIfUnchanged";
import { readChatMap } from "@/clients/maps/readChatMap/readChatMap";
import { UserClient } from "@/clients/UserClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import {
  buildPendingDashboardBlock,
  buildPendingMapBlock,
  makeMapBlockIdFromCardId,
} from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/buildPendingDashboardBlock";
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

/**
 * Every dashboard in the workspace, as candidates for the agent's name
 * match: id, name, chart count, and last save. The workspace filter is
 * load-bearing: without it, the select policy also returns public
 * dashboards of other workspaces.
 */
export async function loadWorkspaceDashboardCandidates(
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

/** Whether the current user may edit the dashboard. */
export function canEditDashboard(dashboardId: string): Promise<boolean> {
  return UserClient.canAccessResource({
    resourceType: "dashboard",
    resourceId: dashboardId,
    minRole: "editor",
  });
}

/**
 * Whether the dashboard belongs to `workspaceId` under caller RLS and the
 * caller holds editor access to it.
 */
export async function canEditWorkspaceDashboard(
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

type AppendBlockOptions = Readonly<{
  workspaceId: Workspace.Id;
  dashboardId: string;
  block: ChatGeneratedDashboardBlock;
  cardId?: string;
  isCurrent?: () => boolean;
}>;

function _checkExistingCardMapBlock(
  options: Readonly<{
    data: ReturnType<typeof upgradeAvaPageData>;
    stableMapBlockId: string;
    mapId: string;
  }>,
): "already_saved" | "collision" | "absent" {
  const existing = (options.data.content ?? []).find((item) => {
    return item.props?.id === options.stableMapBlockId;
  });
  if (!existing) {
    return "absent";
  }
  const existingMapId = (existing.props as { mapId?: unknown } | undefined)
    ?.mapId;
  return existing.type === "Map" && existingMapId === options.mapId
    ? "already_saved"
    : "collision";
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
      ? buildPendingMapBlock({ mapId: block.mapId, blockId: stableMapBlockId })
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

async function _verifyMapForSave(
  options: Readonly<{
    append: AppendBlockOptions;
    data: ReturnType<typeof upgradeAvaPageData>;
    stableMapBlockId: string | undefined;
  }>,
): Promise<AppendDashboardBlockResult | undefined> {
  const { append, data, stableMapBlockId } = options;
  if (append.block.kind !== "Map") {
    return undefined;
  }
  if (stableMapBlockId) {
    const match = _checkExistingCardMapBlock({
      data,
      stableMapBlockId,
      mapId: append.block.mapId,
    });
    if (match === "already_saved") {
      return append.isCurrent && !append.isCurrent()
        ? { kind: "stale" }
        : { kind: "saved" };
    }
    if (match === "collision") {
      return { kind: "unavailable" };
    }
  }
  const mapResult = await readChatMap({
    workspaceId: append.workspaceId,
    mapId: append.block.mapId,
  });
  if (mapResult.kind === "network_error") {
    return { kind: "failed" };
  }
  return mapResult.kind === "ready" ? undefined : { kind: "map_unavailable" };
}

/** One read, append, and save. Undefined when the row changed meanwhile. */
async function _trySave(
  params: Readonly<{
    append: AppendBlockOptions;
    stableMapBlockId: string | undefined;
  }>,
): Promise<AppendDashboardBlockResult | undefined> {
  const { append, stableMapBlockId } = params;
  const dashboard = await DashboardClient.getById({
    id: append.dashboardId as Dashboard.Id,
  });
  if (!dashboard || dashboard.workspaceId !== append.workspaceId) {
    return { kind: "unavailable" };
  }
  const data = upgradeAvaPageData(dashboard.config as AvaPageGenericData);
  const earlyOutcome = await _verifyMapForSave({
    append,
    data,
    stableMapBlockId,
  });
  if (earlyOutcome) {
    return earlyOutcome;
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
  const updated = await updateDashboardRowIfUnchanged({
    dbClient: AvaSupabase.db(),
    dashboard,
    dbUpdate: DashboardParsers.fromModelUpdateToDBUpdate({ config }),
  });
  return updated ? { kind: "saved" } : undefined;
}

/**
 * Appends one block to a dashboard's stored content, prepares column
 * bindings as the editor's Save does, and saves only if nobody changed the
 * row since it was read, reading again and retrying once. The published
 * snapshot is never touched.
 */
export async function appendBlockToDashboard(
  options: AppendBlockOptions,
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
