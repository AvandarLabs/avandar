import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { saveDashboardIfUnchanged } from "@/clients/dashboards/saveDashboardIfUnchanged/saveDashboardIfUnchanged";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type {
  DashboardEditorSeedVersion,
  DashboardEditorStateManager,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { QueryClient } from "@tanstack/react-query";

/** Full target and mutation context captured for one queued dashboard save. */
export type QueuedDashboardSave = Readonly<{
  workspaceId: Dashboard.T["workspaceId"];
  dashboardId: Dashboard.Id;
  dashboardTitle: string;
  seedVersion: DashboardEditorSeedVersion;
  conflictMessage: string;
  savedData: AvaPageData;
  epoch: number;
  savedMessage: string;
  queryClient: QueryClient;
  saveIfUnchangedAsync: typeof saveDashboardIfUnchanged;
  dispatch: ReturnType<typeof DashboardEditorStateManager.useDispatch>;
  onError: (error: unknown) => void;
  isCurrentVisit: () => boolean;
}>;

/** Live queued and active writes sharing the latest successful row version. */
export type SaveQueueSlot = {
  dashboardId: string;
  inFlight: boolean;
  active: QueuedDashboardSave | undefined;
  queued: QueuedDashboardSave | undefined;
  settled: Promise<void>;
  resolveSettled: () => void;
  expectedVersion?: DashboardEditorSeedVersion;
};

/** Write outcome broadcast to a mounted or reopened dashboard editor. */
export type SaveSettlement = {
  entry: QueuedDashboardSave;
  isConflict?: boolean;
  hasLaterPendingSave?: boolean;
  seedVersion?: DashboardEditorSeedVersion;
  baseVersion?: DashboardEditorSeedVersion;
};
