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

/**
 * Identifies one chat edit within one visit to the dashboard editor. Callers
 * of `DashboardEditBridge` pass it to look up the edit's recorded outcome or
 * to claim its one-time analytics event.
 */
export type DashboardEditKey = { epoch: number; pendingId: string };

/**
 * The dashboard editor visit that was open at one moment, as
 * `DashboardEditBridge.getRoute` reports it. Chat keeps the value from when
 * a turn or an edit began, so an edit meant for an earlier visit is dropped.
 */
export type DashboardEditRoute = {
  /** Absent when no dashboard editor is open. */
  dashboardId?: string;
  /** Tells apart separate visits to the editor, even for one dashboard. */
  epoch: number;
};

/** Workspace-scoped bridge for delivering chat edits to the active editor. */
export type DashboardEditBridge = {
  getRoute: () => DashboardEditRoute;
  submit: (
    options: Readonly<SubmitDashboardEditOptions>,
  ) => Promise<DashboardEditDeliveryOutcome>;
  getReceipt?: (
    options: Readonly<DashboardEditKey>,
  ) => DashboardEditReceipt | undefined;
  claimAnalytics?: (options: Readonly<DashboardEditKey>) => boolean;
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
