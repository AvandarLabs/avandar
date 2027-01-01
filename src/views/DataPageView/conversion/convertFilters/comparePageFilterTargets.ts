import { getFilterFieldKey } from "./mergeFiltersOnFields";
import type { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import type { FieldEffect } from "./filterConversionTypes";
import type { FilterCandidate } from "./mergeFiltersOnFields";

/** Checks whether the scope includes the legacy filter field. */
export function scopeAppliesToField({
  scope,
  expected,
}: Readonly<{
  scope: ReturnType<typeof BlockFilterScope.get>;
  expected: string;
}>): boolean {
  return scope.applied.some(({ target }) => {
    return "datasetId" in target && getFilterFieldKey(target) === expected;
  });
}

type GetAdditionalTargetsOptions = {
  hasKnownScope: boolean;
  scope: ReturnType<typeof BlockFilterScope.get>;
  candidate: FilterCandidate;
  sourceIds: readonly string[];
  expected: string;
};

/** Finds additional fields reached after conversion. */
export function getAdditionalTargets({
  hasKnownScope,
  scope,
  candidate,
  sourceIds,
  expected,
}: Readonly<GetAdditionalTargetsOptions>): string[] {
  return (
    hasKnownScope
      ? scope.applied.map(({ target }) => {
          return target;
        })
      : candidate.targets.filter(({ datasetId }) => {
          return sourceIds.includes(datasetId);
        })
  ).flatMap((target) => {
    return "datasetId" in target && getFilterFieldKey(target) !== expected
      ? [target.columnName]
      : [];
  });
}

/** Describes the chart field targets that changed. */
export function describeChangedTargets({
  additionalTargets,
  missingTarget,
  oldTarget,
  hasKnownScope,
}: Readonly<{
  additionalTargets: readonly string[];
  missingTarget: boolean;
  oldTarget: FieldEffect;
  hasKnownScope: boolean;
}>): string[] {
  const additionalFields = additionalTargets
    .map((name) => {
      return `“${name}”`;
    })
    .join(", ");
  const differences = [
    ...(missingTarget
      ? [`It no longer filters “${oldTarget.target.columnName}”.`]
      : []),
    ...(additionalFields
      ? [
          hasKnownScope
            ? `It also filters ${additionalFields}.`
            : `The result columns could not be verified. It may also filter ${additionalFields}.`,
        ]
      : []),
  ];
  return differences;
}
