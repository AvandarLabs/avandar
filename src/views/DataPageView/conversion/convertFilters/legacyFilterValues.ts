import { isPlainObject } from "@avandar/utils";
import { DataVizFilters } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizFilters/DataVizFilters";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { Props as FilterPBlockProps } from "@/views/DataPagesApp/AvaPage/pblocks/FilterPBlock/FilterPBlock";
import type { DataPageFilterRecord } from "@/views/DataPagesApp/DataPageFilterStateManager/DataPageFilterStateManager";

/** A filter stored in a legacy page configuration. */
export type LegacyFilter = {
  blockId: string;
  scope: "page" | "local";
  index?: number;
  mode: FilterPBlockProps["mode"];
  options: string[];
  record: DataPageFilterRecord;
};

/** Field metadata used to convert a legacy filter. */
export type DatasetField = Extract<
  DataPageDocument.FieldTarget,
  { datasetId: string }
>;

/** Reads the starting predicate of a legacy page or chart filter. */
export function readLegacyFilter(
  props: unknown,
  blockId: string,
  columnName: string,
  scope: "page" | "local",
): LegacyFilter | undefined {
  if (!isPlainObject(props)) {
    return undefined;
  }
  const { mode } = props;
  const id = props.filterId ?? props.id;
  if (
    typeof id !== "string" ||
    !id ||
    (mode !== "select_single" && mode !== "select_multi" && mode !== "contains")
  ) {
    return undefined;
  }
  const savedLabel = typeof props.label === "string" ? props.label : "";
  if (scope === "page" && !savedLabel) {
    return undefined;
  }
  const label =
    scope === "local" && !savedLabel.trim() ? columnName || id : savedLabel;
  const defaultValue =
    typeof props.defaultValue === "string" ? props.defaultValue : "";
  const record = DataVizFilters.localFilterToRecord({
    filter: { id, label, columnName, mode, optionsRaw: "", defaultValue },
    value: DataVizFilters.parseLocalFilterDefaultValue({ defaultValue, mode }),
  });
  return {
    blockId,
    scope,
    mode,
    record,
    options: DataVizFilters.parseLocalFilterOptions(
      typeof props.optionsRaw === "string" ? props.optionsRaw : "",
    ),
  };
}

/** Gets the values that the legacy operator actually uses. */
export function getLegacyFilterValues({ record }: LegacyFilter): string[] {
  const { value, operator } = record;
  if (value === undefined || (typeof value === "string" && !value.trim())) {
    return [];
  }
  if (operator === "contains") {
    return Array.isArray(value) && value.length === 0 ? [] : [String(value)];
  }
  const values = typeof value !== "object" ? [value] : value;
  return (operator === "equals" ? values.slice(0, 1) : values).map(String);
}

/** Describes a filter's starting value in the dry-run report. */
export function describeLegacyFilter(filter: LegacyFilter): string {
  const values = getLegacyFilterValues(filter);
  return `${filter.record.label}: ${values.length ? values.join(", ") : "All"}`;
}

/** Whether dropping the first filter leaves a different starting predicate. */
export function dropsStartingPredicate(
  loser: LegacyFilter,
  winner: LegacyFilter,
): boolean {
  const lost = new Set(getLegacyFilterValues(loser));
  if (!lost.size) {
    return false;
  }
  const kept = new Set(getLegacyFilterValues(winner));
  return (
    (loser.mode === "contains") !== (winner.mode === "contains") ||
    lost.size !== kept.size ||
    [...lost].some((value) => {
      return !kept.has(value);
    })
  );
}

/** Stores a legacy filter's input and choice on its surviving source fields. */
export function makeFilterFromLegacy({
  filter,
  targets,
}: Readonly<{
  filter: LegacyFilter;
  targets: DatasetField[];
}>): DataPageDocument.Filter {
  const { filterId: id, label } = filter.record;
  const { mode, options } = filter;
  const defaults = getLegacyFilterValues(filter);
  const base = { id, label, targets };
  return mode === "contains"
    ? { ...base, mode, default: defaults[0] ?? "" }
    : { ...base, mode, defaults, options };
}
