import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type {
  getChartFilterEffects,
  FilterEffect,
} from "../getChartFilterEffects/getChartFilterEffects";
import type { DatasetField, LegacyFilter } from "./legacyFilterValues";
import type { FilterCandidate } from "./mergeFiltersOnFields";
import type { Props as DataVizPBlockProps } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizPBlock";

/** A chart and its saved inputs for `convertFilters` to compare. */
export type LegacyChartInput = {
  block: DataPageDocument.GadgetBlock;
  props: DataVizPBlockProps;
};

/** Changes to a stored chart after converting its filters. */
export type ChartChange = Partial<
  Pick<
    DataPageDocument.GadgetBlock,
    "name" | "hideName" | "settings" | "pageFilters" | "ownFilters"
  >
>;

/** An existing filter that reaches a known dataset field. */
export type FieldEffect = Extract<FilterEffect, { type: "field" }>;

/** Page filter sharing a field with a higher-priority filter. */
export type PageMerge = {
  losing: LegacyFilter;
  winning: LegacyFilter;
  chartsWithCopy: ChartFilters[];
  targets: DatasetField[];
};

/** Legacy filters and their known effects for a single chart. */
export type ChartFilters = {
  input: LegacyChartInput;
  pageEffects: Map<LegacyFilter, FilterEffect>;
  ownEffects: Map<LegacyFilter, FieldEffect>;
  migratedFilters: FilterCandidate[];
  keptOwnFilters: Set<LegacyFilter>;
  fixed: LegacyFilter[];
  canFilterSourceRows: boolean;
  resultNames: ReturnType<typeof getChartFilterEffects>["resultNames"];
  projectedResultNames: readonly string[] | undefined;
  unverifiedPageFilters: Set<LegacyFilter>;
};
