import type { Workspace } from "$/models/Workspace/Workspace";
import type { DashboardEdit } from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";

/**
 * How saving a chat edit (a rename or a placed block) to a stored dashboard
 * ended. `editor` means the dashboard is open in the editor, so nothing was
 * written. `map_unavailable` means the inserted map is no longer readable.
 */
export type SaveDashboardEditResult = {
  kind:
    | "saved"
    | "unchanged"
    | "stale"
    | "failed"
    | "unavailable"
    | "map_unavailable"
    | "editor";
  fallback?: boolean;
};

/** Inputs for `AgentDashboards.saveDashboardEdit`. */
export type SaveDashboardEditOptions = {
  workspaceId: Workspace.Id;
  dashboardId: string;
  edit: DashboardEdit;
  isCurrent: () => boolean;
  isEditing: () => boolean;
};
