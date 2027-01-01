import { getLegacyFilterValues } from "./legacyFilterValues";
import type { DatasetField, LegacyFilter } from "./legacyFilterValues";

/** A converted filter and its source label for reporting. */
export type FilterCandidate = { filter: LegacyFilter; targets: DatasetField[] };

type FilterMerge = {
  losing: LegacyFilter;
  winning: LegacyFilter;
  targets: DatasetField[];
};

/** Identifies one dataset field across legacy filters and converted targets. */
export function getFilterFieldKey({
  datasetId,
  columnName,
}: DatasetField): string {
  return JSON.stringify([datasetId, columnName]);
}

/**
 * Chooses one filter per field for the page or a chart. The first active
 * starting value takes precedence, followed by the original filter order.
 */
export function mergeFiltersOnFields(candidates: readonly FilterCandidate[]): {
  survivors: FilterCandidate[];
  merges: FilterMerge[];
} {
  const byField = new Map<string, FilterCandidate>();
  const withStartingValue = candidates.filter(({ filter }) => {
    return getLegacyFilterValues(filter).length > 0;
  });
  [...withStartingValue, ...candidates].forEach((candidate) => {
    candidate.targets.forEach((target) => {
      const key = getFilterFieldKey(target);
      if (!byField.has(key)) {
        byField.set(key, candidate);
      }
    });
  });

  const merges: FilterMerge[] = [];
  const survivors = candidates.flatMap((candidate) => {
    const losing = candidate.filter;
    const targets = candidate.targets.filter((target) => {
      const winning = byField.get(getFilterFieldKey(target))?.filter;
      if (!winning || winning === losing) {
        return true;
      }
      const merge = merges.find((pair) => {
        return pair.losing === losing && pair.winning === winning;
      });
      if (merge) {
        merge.targets.push(target);
      } else {
        merges.push({ losing, winning, targets: [target] });
      }
      return false;
    });
    return targets.length ? [{ filter: losing, targets }] : [];
  });
  return { survivors, merges };
}
