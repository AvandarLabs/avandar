import type { AvaMap } from "$/models/AvaMap/AvaMap.ts";
import type { QueryReads } from "$/models/DataPage/publishing/getQueryReads/getQueryReads.ts";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings.ts";
import type { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig.ts";
import type { Dataset } from "$/models/datasets/Dataset/Dataset.ts";

/** A chart on the page, and what its query reads. */
export type PublishChart = {
  blockId: string;
  /** The question the chart answers, or `undefined` when it has none. */
  name: string | undefined;
  datasetIds: readonly Dataset.Id[];
  reads: QueryReads;
};

/** One dataset dependency named by a publication query. */
export type PublishDatasetRead = {
  datasetId: Dataset.Id;
  datasetName: string;
  /** `"unknown"` when nobody can list what the map reads. */
  columnNames: readonly string[] | "unknown";
  /** Current dataset column names, when visible to the publisher. */
  availableColumns?: readonly string[];
};

/** A derived dataset and the transitive sources its definition reads. */
export type PublishDerivedDataset = {
  datasetId: Dataset.Id;
  datasetName: string;
  sourceReads: readonly PublishDatasetRead[];
};

/** A map on the page, and what it reads directly. */
export type PublishMap = {
  mapId: AvaMap.Id;
  name: string;
  reads: readonly PublishDatasetRead[];
};

/** A dataset the page's charts use, and the columns it has now. */
export type PublishDataset = {
  id: Dataset.Id;
  name: string;
  availableColumns: readonly string[];
};

/** Exactly what one dataset's published file holds. */
export type PublishDatasetPlan = {
  datasetId: Dataset.Id;
  columns: readonly string[] | "all";
  rowFilters: readonly PublishSliceConfig.RowFilter[];
  /** Block ids of the charts that read the dataset, in page order. */
  usedBy: readonly string[];
};

type DatasetRef = { datasetId: Dataset.Id; datasetName: string };

/** A reason the page cannot be published until someone changes something. */
export type PublishBlocker =
  | (DatasetRef & {
      kind: "derived_dataset_needs_choice";
      limitedSources: readonly DatasetRef[];
    })
  | (DatasetRef & { kind: "missing_columns"; columnNames: readonly string[] })
  | (DatasetRef & { kind: "no_columns_selected" })
  | (DatasetRef & { kind: "incomplete_row_filter"; columnName: string })
  | (DatasetRef & {
      kind: "missing_chart_columns";
      chartNames: ReadonlyArray<string | undefined>;
    })
  | (DatasetRef & {
      kind: "map_shows_held_back_data";
      mapName: string;
      reason: "rows" | "unknown";
    })
  | (DatasetRef & {
      kind: "map_shows_held_back_data";
      mapName: string;
      reason: "columns";
      columnNames: readonly string[];
    });

/** Something the author should know before publishing. */
export type PublishWarning =
  | (DatasetRef & {
      kind: "held_back_columns";
      blockId: string;
      chartName: string | undefined;
      columnNames: readonly string[] | "unknown";
    })
  | (DatasetRef & { kind: "publishes_every_column" });

/** Inputs needed to plan which datasets and columns a publish includes. */
export type PlanPublishDatasetsOptions = {
  settings: PublishSettings.T;
  datasets: readonly PublishDataset[];
  charts: readonly PublishChart[];
  /** Empty for a workspace publish, which writes no file for a map. */
  maps: readonly PublishMap[];
  pageFilterColumns: readonly string[];
  /** Derived datasets used by charts or public maps. */
  derivedDatasets?: readonly PublishDerivedDataset[];
};

/** Planned dataset slices, blockers, and warnings for publishing a page. */
export type PublishDatasetsPlan = {
  datasets: PublishDatasetPlan[];
  blockers: PublishBlocker[];
  warnings: PublishWarning[];
};
