/* oxlint-disable typescript/no-namespace */
import {
  DASHBOARD_SNAPSHOT_TRANSITION_KINDS,
  DASHBOARD_VISIBILITIES,
} from "$/models/Dashboard/Dashboard.constants.ts";
import type {
  DashboardId,
  DashboardModel,
  DashboardSnapshotTransitionKind,
  DashboardVisibility,
} from "$/models/Dashboard/Dashboard.types.ts";

export { DashboardParsers } from "$/models/Dashboard/DashboardParsers/DashboardParsers.ts";

export { collectDatasetIds } from "$/models/Dashboard/collectDatasetIds/collectDatasetIds.ts";

export { countShareableDashboards } from "$/models/Dashboard/countShareableDashboards/countShareableDashboards.ts";

/** Dashboard available to dashboard callers. */
export namespace Dashboard {
  /** All persisted publication states. */
  export const visibilities = DASHBOARD_VISIBILITIES;
  /** All durable snapshot transition states. */
  export const snapshotTransitionKinds = DASHBOARD_SNAPSHOT_TRANSITION_KINDS;
  /** Public type for t. */
  export type T<K extends keyof DashboardModel = "Read"> = DashboardModel[K];
  /** Public type for ID. */
  export type Id = DashboardId;
  /** Public type for visibility. */
  export type Visibility = DashboardVisibility;
  /** Public type for snapshot transition kind. */
  export type SnapshotTransitionKind = DashboardSnapshotTransitionKind;
}
