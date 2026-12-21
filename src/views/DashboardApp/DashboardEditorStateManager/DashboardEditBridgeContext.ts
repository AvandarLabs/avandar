import { createContext, useContext } from "react";
import type { DashboardEdit } from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";
import type {
  DashboardEditOutcome,
  DashboardEditReceipt,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";

/** Outcome of submitting a dashboard edit to the active editor draft. */
export type DashboardEditDeliveryOutcome = DashboardEditOutcome;

/** Inputs for submitting one dashboard edit through the editor bridge. */
export type SubmitDashboardEditOptions = {
  dashboardId: string;
  epoch: number;
  pendingId: string;
  edit: DashboardEdit;
  isCurrent: () => boolean;
  signal?: AbortSignal;
};

/** Workspace-scoped bridge for delivering chat edits to the active editor. */
export type DashboardEditBridge = {
  getRoute: () => { dashboardId?: string; epoch: number };
  submit: (
    options: Readonly<SubmitDashboardEditOptions>,
  ) => Promise<DashboardEditDeliveryOutcome>;
  getReceipt?: (options: {
    epoch: number;
    pendingId: string;
  }) => DashboardEditReceipt | undefined;
  claimAnalytics?: (options: { epoch: number; pendingId: string }) => boolean;
  isDirty?: () => boolean;
};

const DASHBOARD_EDITOR_PATHNAME_PATTERN =
  /^\/[^/]+\/dashboards\/edit\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/|$)/i;

/** Extracts the dashboard UUID from a dashboard editor pathname. */
export function getEditorDashboardIdFromPathname(
  pathname: string,
): string | undefined {
  return pathname.match(DASHBOARD_EDITOR_PATHNAME_PATTERN)?.[1];
}

const DEFAULT_BRIDGE: DashboardEditBridge = {
  getRoute: () => {
    return { dashboardId: undefined, epoch: 0 };
  },
  submit: async () => {
    return "stale";
  },
};

/** React context carrying the workspace-scoped dashboard edit bridge. */
export const DashboardEditBridgeContext =
  createContext<DashboardEditBridge>(DEFAULT_BRIDGE);

/** Returns the workspace-scoped dashboard edit delivery bridge. */
export function useDashboardEditBridge(): DashboardEditBridge {
  return useContext(DashboardEditBridgeContext);
}
