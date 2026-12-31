import { constant, matchLiteral } from "@avandar/utils";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { DashboardParsers } from "$/models/Dashboard/DashboardParsers";
import {
  checkForSavedMap,
  checkPreWriteState,
  getInsertedMap,
  verifyMapAccess,
} from "@/clients/dashboards/AgentDashboards/dashboardEditCheckHelpers";
import { DashboardClient } from "@/clients/dashboards/DashboardClient/DashboardClient";
import { countDashboardTiles } from "@/clients/dashboards/findDashboardTile/findDashboardTile";
import { updateDashboardRowIfUnchanged } from "@/clients/dashboards/updateDashboardRowIfUnchanged";
import { UserClient } from "@/clients/UserClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { buildPendingDashboardBlock } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/buildPendingDashboardBlock";
import { makeMapBlockIdFromCardId } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/makeMapBlockIdFromCardId";
import {
  applyDashboardEdit,
  type DashboardEdit,
} from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";
import { DashboardColumnBindingPreparation } from "@/views/DashboardApp/AvaPage/utils/DashboardColumnBindingPreparation/DashboardColumnBindingPreparation";
import { upgradeAvaPageData } from "@/views/DashboardApp/AvaPage/utils/upgradeAvaPageData";
import { DashboardSaveQueue } from "@/views/DashboardApp/DashboardEditorView/DashboardSaveQueue/DashboardSaveQueue";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChatGeneratedDashboardBlock } from "$/types/chat.types";
import type {
  SaveDashboardEditOptions,
  SaveDashboardEditResult,
} from "@/clients/dashboards/AgentDashboards/AgentDashboards.types";
import type { AgentDashboardCandidate } from "@/lib/agent/dataAgent/dashboards/getAgentDashboardTargetFromOptions";
import type {
  AvaPageData,
  AvaPageGenericData,
} from "@/views/DashboardApp/AvaPage/AvaPage.types";

/** How saving a block to a dashboard ended. */
export type AppendDashboardBlockResult =
  | { kind: "saved" }
  | { kind: "stale" }
  | { kind: "unavailable" }
  /** The referenced map is no longer readable in this workspace. */
  | { kind: "map_unavailable" }
  /** The request failed, most often for want of a connection. */
  | { kind: "failed" };

type AppendBlockOptions = {
  workspaceId: Workspace.Id;
  dashboardId: string;
  block: ChatGeneratedDashboardBlock;
  cardId?: string;
  isCurrent?: () => boolean;
};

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

async function _buildDbUpdate(options: {
  dashboard: Dashboard.T;
  data: AvaPageData;
  edit: DashboardEdit;
  workspaceId: Workspace.Id;
}): Promise<
  | { changed: false }
  | {
      changed: true;
      fallback: boolean;
      dbUpdate: ReturnType<typeof DashboardParsers.fromModelUpdateToDBUpdate>;
    }
> {
  const { dashboard, data, edit, workspaceId } = options;
  const applied = applyDashboardEdit({ data, edit });
  if (edit.kind === "rename") {
    const rowNameDiffers = dashboard.name !== edit.title;
    if (!applied.changed && !rowNameDiffers) {
      return { changed: false };
    }
    return {
      changed: true,
      fallback: false,
      dbUpdate: DashboardParsers.fromModelUpdateToDBUpdate({
        name: edit.title,
        config: applied.data as Dashboard.T["config"],
      }),
    };
  }
  if (!applied.changed) {
    return { changed: false };
  }
  const prepared = await DashboardColumnBindingPreparation.prepareDocument({
    data: applied.data,
    auth: { auth: "workspace", workspaceId },
    queryClient: AvaQueryClient,
  });
  return {
    changed: true,
    fallback: applied.fallback,
    dbUpdate: DashboardParsers.fromModelUpdateToDBUpdate({
      config: prepared as Dashboard.T["config"],
    }),
  };
}

async function _loadDashboardForEdit(
  options: SaveDashboardEditOptions,
): Promise<Dashboard.T | undefined> {
  const dashboard = await DashboardClient.getById({
    id: options.dashboardId as Dashboard.Id,
  });
  return dashboard?.workspaceId === options.workspaceId ? dashboard : undefined;
}

async function _trySaveEdit(
  options: SaveDashboardEditOptions,
): Promise<SaveDashboardEditResult | undefined> {
  const initialBlocked = checkPreWriteState(options);
  if (initialBlocked) {
    return initialBlocked;
  }
  const dashboard = await _loadDashboardForEdit(options);
  if (!dashboard) {
    return { kind: "unavailable" };
  }
  const postLoadBlocked = checkPreWriteState(options);
  if (postLoadBlocked) {
    return postLoadBlocked;
  }
  const { edit, workspaceId } = options;
  const data = upgradeAvaPageData(dashboard.config as AvaPageGenericData);
  const insertedMap = getInsertedMap(edit);
  const savedMapResult = insertedMap
    ? await checkForSavedMap({ save: options, data, insertedMap })
    : undefined;
  if (savedMapResult) {
    return savedMapResult;
  }
  const built = await _buildDbUpdate({ dashboard, data, edit, workspaceId });
  if (!built.changed) {
    return { kind: "unchanged" };
  }
  const postPrepareBlocked =
    checkPreWriteState(options) ??
    (insertedMap
      ? await verifyMapAccess({ save: options, mapId: insertedMap.mapId })
      : undefined);
  if (postPrepareBlocked) {
    return postPrepareBlocked;
  }
  const updated = await updateDashboardRowIfUnchanged({
    dbClient: AvaSupabase.db(),
    dashboard,
    dbUpdate: built.dbUpdate,
  });
  return updated
    ? { kind: "saved", ...(built.fallback ? { fallback: true } : {}) }
    : undefined;
}

async function _saveAttempt(
  options: SaveDashboardEditOptions,
): Promise<SaveDashboardEditResult | undefined> {
  await DashboardSaveQueue.waitForPendingDashboardSaves(options.dashboardId);
  const work = DashboardSaveQueue.runDashboardWrite({
    dashboardId: options.dashboardId,
    work: () => {
      return _trySaveEdit(options);
    },
  });
  await DashboardSaveQueue.trackDashboardWrite({
    dashboardId: options.dashboardId,
    work,
  });
  return await work;
}

async function saveDashboardEdit(
  options: Readonly<SaveDashboardEditOptions>,
): Promise<SaveDashboardEditResult> {
  try {
    if (!options.isCurrent()) {
      return { kind: "stale" };
    }
    if (!(await canEditDashboard(options.dashboardId))) {
      return { kind: "unavailable" };
    }
    const result =
      (await _saveAttempt(options)) ?? (await _saveAttempt(options));
    if (result?.kind === "saved" || result?.kind === "unchanged") {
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

async function appendBlockToDashboard(
  options: Readonly<AppendBlockOptions>,
): Promise<AppendDashboardBlockResult> {
  const { workspaceId, dashboardId, block, cardId, isCurrent } = options;
  const isMapCard = block.kind === "Map" && cardId !== undefined;
  const mapBlockId = isMapCard ? makeMapBlockIdFromCardId(cardId) : undefined;
  if (isMapCard && !mapBlockId) {
    return { kind: "unavailable" };
  }
  const result = await saveDashboardEdit({
    workspaceId,
    dashboardId,
    edit: {
      kind: "insert",
      item: buildPendingDashboardBlock({ block, id: mapBlockId }),
      placement: { edge: "bottom", fallback: false },
    },
    isCurrent: isCurrent ?? constant(true),
    isEditing: constant(false),
  });
  return {
    kind: matchLiteral(result.kind, {
      saved: "saved",
      unchanged: "saved",
      unavailable: "unavailable",
      map_unavailable: "map_unavailable",
      stale: "stale",
      editor: "stale",
      failed: "failed",
    } as const),
  };
}

/**
 * Dashboard client helpers for dashboard edits made from chat: candidate
 * loading, edit checks, and saves that never overwrite someone else's change.
 * Use it when a chat turn or card must find a dashboard target or save to a
 * dashboard that is not open in the editor.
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
   * Saves a rename or a placed block to a stored dashboard without
   * overwriting a change someone else saved meanwhile. Returns how the save
   * ended; `editor` means the dashboard is open in the editor and nothing was
   * written. An inserted map is saved once per block id, and only while the
   * user can still read it.
   *
   * Use it to apply a chat edit outside the editor, for example when the user
   * confirms a dashboard card.
   */
  saveDashboardEdit,

  /**
   * Saves one block at the bottom of a stored dashboard and returns how that
   * save ended. Pass `cardId` for a map so a second try with the same card
   * does not add the map twice.
   */
  appendBlockToDashboard,
};
