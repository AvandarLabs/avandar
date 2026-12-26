import type { PublishDatasetsPlan } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";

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
    return plan.datasets.map(({ datasetId, columns, rowFilters }) => {
      return { datasetId, columns, rowFilters };
    });
  };
  return (
    isDeepEqual({
      left: effectiveDatasets(current),
      right: effectiveDatasets(reviewed),
    }) && isDeepEqual({ left: current.warnings, right: reviewed.warnings })
  );
}
