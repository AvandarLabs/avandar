import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ConversionChange } from "./ConversionChange.types";

type FilterRef = NonNullable<ConversionChange["filterRef"]>;
type DatasetTarget = { datasetId: string; columnName: string };
type StoredFilter = DataPageDocument.T["filters"][number];

function _includesTarget({
  filter,
  related,
  target,
}: Readonly<{
  filter: StoredFilter | undefined;
  related: readonly ConversionChange[];
  target: DatasetTarget;
}>): boolean {
  return (
    Boolean(
      filter?.targets.some((item) => {
        return (
          "datasetId" in item &&
          item.datasetId === target.datasetId &&
          item.columnName === target.columnName
        );
      }),
    ) ||
    related.some((change) => {
      return (
        change.kind === "filter_merged" &&
        change.filterTargets?.some((item) => {
          return (
            item.datasetId === target.datasetId &&
            item.columnName === target.columnName
          );
        })
      );
    })
  );
}

type MissingFilterOptions = {
  filter: StoredFilter | undefined;
  related: readonly ConversionChange[];
  changes: readonly ConversionChange[];
  ref: FilterRef;
  props: Record<string, unknown>;
  chartIndex: number | undefined;
  expected: DatasetTarget | undefined;
  expectedTargets: readonly DatasetTarget[];
  name: string;
  mismatches: string[];
};

function _wasFilterRemoved({
  filter,
  ref,
  changes,
  related,
}: Readonly<{
  filter: StoredFilter | undefined;
  ref: FilterRef;
  changes: readonly ConversionChange[];
  related: readonly ConversionChange[];
}>): boolean {
  if (filter) {
    return (
      ref.scope === "page" &&
      related.some((change) => {
        return (
          change.kind === "filter_removed" &&
          change.filterRef !== undefined &&
          change.blockId === ref.ownerId
        );
      })
    );
  }

  const pageBlockRemoved =
    ref.scope === "page" &&
    changes.some((change) => {
      return change.kind === "filter_removed" && change.blockId === ref.ownerId;
    });
  return (
    related.some((change) => {
      return change.kind === "filter_removed";
    }) || pageBlockRemoved
  );
}

function _handledRemoval(
  options: Readonly<
    Pick<
      MissingFilterOptions,
      | "filter"
      | "related"
      | "changes"
      | "ref"
      | "expectedTargets"
      | "mismatches"
    >
  >,
): boolean {
  const { filter, related, changes, ref, expectedTargets, mismatches } =
    options;
  const wasRemoved = _wasFilterRemoved({ filter, ref, changes, related });
  if (filter || wasRemoved || expectedTargets.length) {
    return wasRemoved;
  }
  if (
    related.some((change) => {
      return (
        change.kind === "filter_kept_in_query" ||
        change.kind === "filter_not_followed"
      );
    })
  ) {
    return true;
  }
  if (
    related.some((change) => {
      return change.kind === "filter_merged";
    })
  ) {
    mismatches.push(
      `Filter ${ref.id} on ${ref.ownerId} fields were not compared: source fields could not be determined`,
    );
    return true;
  }
  return false;
}

/** Reports a missing converted filter or an unverified target. */
export function reportMissingFilterTargets(
  options: Readonly<MissingFilterOptions>,
): void {
  const {
    filter,
    related,
    changes,
    ref,
    props,
    chartIndex,
    expected,
    expectedTargets,
    name,
    mismatches,
  } = options;
  if (
    _handledRemoval({
      filter,
      related,
      changes,
      ref,
      expectedTargets,
      mismatches,
    })
  ) {
    return;
  }
  const missingTarget = expectedTargets.some((target) => {
    return !_includesTarget({ filter, related, target });
  });
  const missingControl = !filter && expectedTargets.length === 0;
  if (missingTarget || missingControl || (filter && !filter.targets.length)) {
    const field =
      name || (typeof props.columnId === "string" ? props.columnId : ref.id);
    mismatches.push(
      `Missing filter field ${field} (${ref.scope} ${ref.id} on ${ref.ownerId})`,
    );
  } else if (chartIndex !== undefined && !expected) {
    mismatches.push(
      `Filter ${ref.id} on ${ref.ownerId} field was not compared: source field could not be determined`,
    );
  }
}
