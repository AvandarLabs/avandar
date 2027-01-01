import { prop } from "@avandar/utils";
import { FieldFilterMerges } from "./FieldFilterMerges";
import type { BlockFilterScope } from "$/models/DataPage/filters/BlockFilterScope/BlockFilterScope";
import type { FilterCandidate } from "./FieldFilterMerges";
import type { FieldEffect } from "./filterConversionTypes";

function _scopeAppliesToField({
  scope,
  expected,
}: Readonly<{
  scope: ReturnType<typeof BlockFilterScope.get>;
  expected: string;
}>): boolean {
  return scope.applied.some(({ target }) => {
    return (
      "datasetId" in target &&
      FieldFilterMerges.getFilterFieldKey(target) === expected
    );
  });
}

type GetAdditionalTargetsOptions = {
  hasKnownScope: boolean;
  scope: ReturnType<typeof BlockFilterScope.get>;
  candidate: FilterCandidate;
  sourceIds: readonly string[];
  expected: string;
};

function _getAdditionalTargets({
  hasKnownScope,
  scope,
  candidate,
  sourceIds,
  expected,
}: Readonly<GetAdditionalTargetsOptions>): string[] {
  return (
    hasKnownScope
      ? scope.applied.map(prop("target"))
      : candidate.targets.filter(({ datasetId }) => {
          return sourceIds.includes(datasetId);
        })
  ).flatMap((target) => {
    return "datasetId" in target &&
      FieldFilterMerges.getFilterFieldKey(target) !== expected
      ? [target.columnName]
      : [];
  });
}

function _describeChangedTargets({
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

/** Compares the page filter fields used by the old and new readers. */
export const PageFilterTargets = {
  /** Checks whether the scope includes the legacy filter field. */
  scopeAppliesToField: _scopeAppliesToField,

  /** Finds additional fields reached after conversion. */
  getAdditionalTargets: _getAdditionalTargets,

  /** Describes the chart field targets that changed. */
  describeChangedTargets: _describeChangedTargets,
};
