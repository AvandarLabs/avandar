import { makeObject } from "@avandar/utils";
import { PublishPreviewStaleError } from "@/clients/dashboards/DashboardClient/PublishPreviewStaleError";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type {
  PublishDatasetsPlan,
  PublishWarning,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { PublishDashboardParams } from "@/clients/dashboards/DashboardClient/DashboardClient.types";

/**
 * Deeply compares plain JSON-like values for publish preview freshness checks.
 */
export function isDeepEqual({
  left,
  right,
}: Readonly<{ left: unknown; right: unknown }>): boolean {
  if (left === right) {
    return true;
  }
  if (
    typeof left !== "object" ||
    left === null ||
    typeof right !== "object" ||
    right === null
  ) {
    return false;
  }
  if (Array.isArray(left) || Array.isArray(right)) {
    return (
      Array.isArray(left) &&
      Array.isArray(right) &&
      left.length === right.length &&
      left.every((value, index) => {
        return isDeepEqual({ left: value, right: right[index] });
      })
    );
  }
  const keys = Object.keys(left);
  return (
    keys.length === Object.keys(right).length &&
    keys.every((key) => {
      return (
        Object.hasOwn(right, key) &&
        isDeepEqual({
          left: Reflect.get(left, key),
          right: Reflect.get(right, key),
        })
      );
    })
  );
}

/**
 * Throws when the dashboard is not the one whose publish preview was reviewed.
 * `publishDashboard` calls it first, so nothing unreviewed is published.
 */
export function assertFreshReviewedConfig({
  dashboard,
  params,
}: Readonly<{
  dashboard: Dashboard.T;
  params: PublishDashboardParams;
}>): void {
  if (
    params.reviewedPublish &&
    !isDeepEqual({
      left: dashboard.config,
      right: params.reviewedPublish.dashboardConfig,
    })
  ) {
    throw new PublishPreviewStaleError(params.dashboardId);
  }
}

function _normalizeWarning(warning: Readonly<PublishWarning>): PublishWarning {
  return warning.kind === "held_back_columns" &&
    Array.isArray(warning.columnNames)
    ? { ...warning, columnNames: warning.columnNames.toSorted() }
    : warning;
}

function _warningSortKey(warning: Readonly<PublishWarning>): string {
  return `${warning.kind}:${warning.datasetId}:${warning.kind === "held_back_columns" ? warning.blockId : ""}`;
}

/**
 * Checks whether two publish plans have the same effective datasets and
 * warnings.
 */
export function hasMatchingEffectivePlan({
  current,
  reviewed,
}: Readonly<{
  current: PublishDatasetsPlan;
  reviewed: PublishDatasetsPlan;
}>): boolean {
  const effectiveDatasets = (plan: PublishDatasetsPlan) => {
    return makeObject(plan.datasets, {
      key: "datasetId",
      valueFn: ({ columns, rowFilters }) => {
        return {
          columns: columns === "all" ? columns : columns.toSorted(),
          rowFilters,
        };
      },
    });
  };
  const normalizedWarnings = (warnings: readonly PublishWarning[]) => {
    return warnings.map(_normalizeWarning).toSorted((left, right) => {
      return _warningSortKey(left).localeCompare(_warningSortKey(right));
    });
  };
  return (
    isDeepEqual({
      left: effectiveDatasets(current),
      right: effectiveDatasets(reviewed),
    }) &&
    isDeepEqual({
      left: normalizedWarnings(current.warnings),
      right: normalizedWarnings(reviewed.warnings),
    })
  );
}
