import { constant, matchLiteral } from "@avandar/utils";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { DashboardParsers } from "$/models/Dashboard/DashboardParsers";
import { DashboardClient } from "@/clients/dashboards/DashboardClient/DashboardClient";
import { countDashboardTiles } from "@/clients/dashboards/findDashboardTile/findDashboardTile";
import { updateDashboardRowIfUnchanged } from "@/clients/dashboards/updateDashboardRowIfUnchanged";
import { UserClient } from "@/clients/UserClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { buildPendingDashboardBlock } from "@/views/DashboardApp/AvaPage/pblocks/buildPendingDashboardBlock/buildPendingDashboardBlock";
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
import type { AgentDashboardCandidate } from "@/lib/agent/dataAgent/dashboards/getAgentDashboardTargetFromOptions";
import type { AvaPageGenericData } from "@/views/DashboardApp/AvaPage/AvaPage.types";

/** How saving a block to a dashboard ended. */
export type AppendDashboardBlockResult =
  | { kind: "saved" }
  | { kind: "stale" }
  | { kind: "unavailable" }
  | { kind: "failed" };

/** How saving a resolved dashboard edit (rename or positioned insert) ended. */
export type SaveDashboardEditResult = {
  kind: "saved" | "unchanged" | "stale" | "failed" | "unavailable" | "editor";
  fallback?: boolean;
};

/** Inputs for `saveDashboardEdit`. */
export type SaveDashboardEditOptions = {
  workspaceId: Workspace.Id;
  dashboardId: string;
  edit: DashboardEdit;
  isCurrent: () => boolean;
  isEditing: () => boolean;
};

/**
 * Every dashboard in the workspace, as candidates for the agent's name
 * match: id, name, chart count, and last save.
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

async function _buildDbUpdate(options: {
  dashboard: Dashboard.T;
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
  const { dashboard, edit, workspaceId } = options;
  const upgraded = upgradeAvaPageData(dashboard.config as AvaPageGenericData);
  const applied = applyDashboardEdit({ data: upgraded, edit });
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

function _checkPreWriteState(
  options: SaveDashboardEditOptions,
): SaveDashboardEditResult | undefined {
  if (!options.isCurrent()) {
    return { kind: "stale" };
  }
  return options.isEditing() ? { kind: "editor" } : undefined;
}

async function _trySaveEdit(
  options: SaveDashboardEditOptions,
): Promise<SaveDashboardEditResult | undefined> {
  const initialBlocked = _checkPreWriteState(options);
  if (initialBlocked) {
    return initialBlocked;
  }
  const dashboard = await DashboardClient.getById({
    id: options.dashboardId as Dashboard.Id,
  });
  if (
    !dashboard ||
    (dashboard.workspaceId !== undefined &&
      dashboard.workspaceId !== options.workspaceId)
  ) {
    return { kind: "unavailable" };
  }
  const postLoadBlocked = _checkPreWriteState(options);
  if (postLoadBlocked) {
    return postLoadBlocked;
  }
  const built = await _buildDbUpdate({
    dashboard,
    edit: options.edit,
    workspaceId: options.workspaceId,
  });
  if (!built.changed) {
    return { kind: "unchanged" };
  }
  const postPrepareBlocked = _checkPreWriteState(options);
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

/**
 * Saves a resolved rename or positioned block insert to a stored dashboard
 * without overwriting a change someone else saved meanwhile. Returns how the
 * save ended; `editor` means the dashboard is open in the editor and nothing
 * was written.
 *
 * Use it to apply a chat edit outside the editor, for example when the user
 * confirms a dashboard card.
 */
export async function saveDashboardEdit(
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

/**
 * Appends one block to a dashboard's stored content (bottom-insert wrapper
 * around `saveDashboardEdit`).
 */
export async function appendBlockToDashboard(
  options: Readonly<{
    workspaceId: Workspace.Id;
    dashboardId: string;
    block: ChatGeneratedDashboardBlock;
  }>,
): Promise<AppendDashboardBlockResult> {
  const result = await saveDashboardEdit({
    workspaceId: options.workspaceId,
    dashboardId: options.dashboardId,
    edit: {
      kind: "insert",
      item: buildPendingDashboardBlock({ block: options.block }),
      placement: { edge: "bottom", fallback: false },
    },
    isCurrent: constant(true),
    isEditing: constant(false),
  });
  return {
    kind: matchLiteral(result.kind, {
      saved: "saved",
      unchanged: "saved",
      unavailable: "unavailable",
      stale: "stale",
      editor: "stale",
      failed: "failed",
    } as const),
  };
}
