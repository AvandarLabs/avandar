import { planPublishDatasets } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.ts";
import type { AvaMap } from "$/models/AvaMap/AvaMap.ts";
import type {
  PublishChart,
  PublishDatasetsPlan,
  PublishMap,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types.ts";
import type { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig.ts";
import type { Dataset } from "$/models/datasets/Dataset/Dataset.ts";

/** Cases dataset fixture for publish planner tests. */
export const CASES = {
  /** Cases dataset identifier. */
  id: "a1b2c3d4-e5f6-4711-8abc-def012345678" as Dataset.Id,
  /** Cases dataset display name. */
  name: "Cases",
  /** Columns available in the cases dataset. */
  availableColumns: ["county", "cases", "onset", "notes"],
};
/** Population dataset fixture for publish planner tests. */
export const POPULATION = {
  /** Population dataset identifier. */
  id: "b1b2c3d4-e5f6-4711-8abc-def012345678" as Dataset.Id,
  /** Population dataset display name. */
  name: "Population",
  /** Columns available in the population dataset. */
  availableColumns: ["fips", "pop"],
};
/** Dataset reference fixture for the cases dataset. */
export const CASES_REF = {
  /** Referenced cases dataset identifier. */
  datasetId: CASES.id,
  /** Referenced cases dataset name. */
  datasetName: "Cases",
};
/** Dataset reference fixture for the population dataset. */
export const POPULATION_REF = {
  /** Referenced population dataset identifier. */
  datasetId: POPULATION.id,
  /** Referenced population dataset name. */
  datasetName: "Population",
};
/** Expected warning when the cases dataset publishes every column. */
export const EVERY_COLUMN = {
  /** Warning kind when a dataset publishes every column. */
  kind: "publishes_every_column",
  ...CASES_REF,
};

/** Creates a custom slice fixture with the given columns and row filters. */
export function makeCustomSlice({
  columns,
  rowFilters = [],
}: Readonly<{
  columns: string[];
  rowFilters?: PublishSliceConfig.RowFilter[];
}>): PublishSliceConfig.T {
  return { mode: "custom", columns, rowFilters };
}

/** Creates a single-value enum row filter fixture for a column. */
export function makeRowFilter(
  columnName: string,
): PublishSliceConfig.RowFilter {
  return { kind: "enum", columnName, values: ["x"] };
}

/** A chart that names columns, unless `reads` says otherwise. */
export function makePublishChart({
  reads,
  ...options
}: Readonly<{
  reads: readonly string[] | PublishChart["reads"];
  datasetIds?: Dataset.Id[];
  aliases?: string[];
}>): PublishChart {
  return {
    blockId: "chart-1",
    name: "Cases by county",
    datasetIds: options.datasetIds ?? [CASES.id],
    reads:
      "kind" in reads
        ? reads
        : {
            kind: "columns",
            columns: [...reads],
            aliases: options.aliases ?? [],
          },
  };
}

/** Creates a publish map fixture referencing the given dataset columns. */
export function makePublishMap({
  columnNames,
  datasetRef = CASES_REF,
}: Readonly<{
  columnNames: readonly string[] | "unknown";
  datasetRef?: typeof CASES_REF;
}>): PublishMap {
  return {
    mapId: "c1b2c3d4-e5f6-4711-8abc-def012345678" as AvaMap.Id,
    name: "Clinics map",
    reads: [{ ...datasetRef, columnNames }],
  };
}

type PlanOptions = {
  slice?: PublishSliceConfig.T;
  slices?: Record<Dataset.Id, PublishSliceConfig.T>;
  charts?: PublishChart[];
  datasets?: Array<typeof CASES>;
  maps?: PublishMap[];
  pageFilterColumns?: string[];
};

/** Plans publish datasets for the cases fixture using optional overrides. */
export function makeDatasetPlan(options: PlanOptions): PublishDatasetsPlan {
  return planPublishDatasets({
    settings: {
      version: 1,
      slices:
        options.slices ?? (options.slice ? { [CASES.id]: options.slice } : {}),
    },
    datasets: options.datasets ?? [CASES],
    charts: options.charts ?? [makePublishChart({ reads: ["county"] })],
    maps: options.maps ?? [],
    pageFilterColumns: options.pageFilterColumns ?? [],
  });
}
