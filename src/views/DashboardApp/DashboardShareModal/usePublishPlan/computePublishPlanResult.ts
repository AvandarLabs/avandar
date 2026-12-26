import { makeBucketRecord, prop } from "@avandar/utils";
import { planPublishDatasets } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { DashboardSliceBuilder } from "@/clients/dashboards/DashboardSliceBuilder/DashboardSliceBuilder";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type {
  PublishDatasetsPlan,
  PublishMap,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { PublishSliceDataset } from "@/views/DashboardApp/DashboardShareModal/PublishSliceSection/PublishSliceSection.types";

const EMPTY_MAPS: readonly PublishMap[] = [];

type BuildSliceDatasetsOptions = {
  chartColumnsLoaded: boolean;
  mapColumnsLoaded: boolean;
  datasets: ReadonlyArray<{ id: Dataset.Id; name: string }>;
  defaultPlan: PublishDatasetsPlan;
  columnsByDataset: Readonly<Record<string, DatasetColumn.T[]>>;
  mapOnlyDatasets: ReadonlyMap<Dataset.Id, string>;
};

type ComputePublishPlanOptions = {
  canPlanCharts: boolean;
  chartColumns: readonly DatasetColumn.T[] | undefined;
  chartDatasets: readonly Dataset.T[] | undefined;
  config: Dashboard.T["config"];
  mapColumns: readonly DatasetColumn.T[] | undefined;
  mapOnlyDatasets: ReadonlyMap<Dataset.Id, string>;
  verifiedMaps: readonly PublishMap[] | undefined;
  settings: PublishSettings.T | undefined;
};

function _buildSliceDatasets(
  options: Readonly<BuildSliceDatasetsOptions>,
): PublishSliceDataset[] {
  const {
    chartColumnsLoaded,
    mapColumnsLoaded,
    datasets,
    defaultPlan,
    columnsByDataset,
    mapOnlyDatasets,
  } = options;
  const chartSliceDatasets = (chartColumnsLoaded ? datasets : []).map(
    ({ id, name }): PublishSliceDataset => {
      const defaultColumns = defaultPlan.datasets.find(({ datasetId }) => {
        return id === datasetId;
      })?.columns;
      return {
        id,
        name,
        columns: columnsByDataset[id] ?? [],
        queriedColumns: defaultColumns === "all" ? [] : (defaultColumns ?? []),
        treatAsAllColumns: defaultColumns === "all",
      };
    },
  );
  const mapSliceDatasets: PublishSliceDataset[] = mapColumnsLoaded
    ? Array.from(mapOnlyDatasets, ([id, name]) => {
        return {
          id,
          name,
          columns: columnsByDataset[id] ?? [],
          queriedColumns: [],
          treatAsAllColumns: false,
          isMapOnly: true,
        };
      })
    : [];
  return [...chartSliceDatasets, ...mapSliceDatasets];
}

function _buildPlanInputs({
  chartDatasets,
  columnsByDataset,
  config,
}: Readonly<{
  chartDatasets: readonly Dataset.T[] | undefined;
  columnsByDataset: Readonly<Record<string, DatasetColumn.T[]>>;
  config: Dashboard.T["config"];
}>) {
  const datasets = (chartDatasets ?? []).map(({ id, name }) => {
    return {
      id,
      name,
      availableColumns: (columnsByDataset[id] ?? []).map(prop("name")),
    };
  });
  return {
    datasets,
    charts: DashboardSliceBuilder.getPublishCharts({
      dashboardConfig: config,
      allDatasetIds: datasets.map(prop("id")),
    }),
    pageFilterColumns: DashboardSliceBuilder.getPageFilterColumns(config),
  };
}

/** Computes the publish plan preview and editable dataset slices. */
export function computePublishPlanResult(
  options: Readonly<ComputePublishPlanOptions>,
): {
  plan: PublishDatasetsPlan | undefined;
  chartPlan: PublishDatasetsPlan | undefined;
  sliceDatasets: PublishSliceDataset[];
} {
  const columnsByDataset = makeBucketRecord(
    [...(options.chartColumns ?? []), ...(options.mapColumns ?? [])],
    { key: "datasetId" },
  );
  const inputs = _buildPlanInputs({
    chartDatasets: options.chartDatasets,
    columnsByDataset,
    config: options.config,
  });
  const preview =
    options.canPlanCharts && options.settings !== undefined
      ? planPublishDatasets({
          ...inputs,
          maps: options.verifiedMaps ?? EMPTY_MAPS,
          settings: options.settings,
        })
      : undefined;
  const defaultPlan = planPublishDatasets({
    ...inputs,
    maps: EMPTY_MAPS,
    settings: PublishSettings.makeEmpty(),
  });
  return {
    plan: options.verifiedMaps === undefined ? undefined : preview,
    chartPlan: options.verifiedMaps === undefined ? preview : undefined,
    sliceDatasets: _buildSliceDatasets({
      chartColumnsLoaded: options.chartColumns !== undefined,
      mapColumnsLoaded: options.mapColumns !== undefined,
      datasets: inputs.datasets,
      defaultPlan,
      columnsByDataset,
      mapOnlyDatasets: options.mapOnlyDatasets,
    }),
  };
}
