import { makeBucketRecord, prop } from "@avandar/utils";
import { useMemo } from "react";
import { planPublishDatasets } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type {
  PublishChart,
  PublishDatasetsPlan,
  PublishDerivedDataset,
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
  parsedCharts: readonly PublishChart[];
  chartDerivedDatasets: readonly PublishDerivedDataset[];
  mapDerivedDatasets: readonly PublishDerivedDataset[];
  pageFilterColumns: string[];
  hasUnsafeCharts: boolean;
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
  parsedCharts,
  pageFilterColumns,
}: Readonly<{
  chartDatasets: readonly Dataset.T[] | undefined;
  columnsByDataset: Readonly<Record<string, DatasetColumn.T[]>>;
  parsedCharts: readonly PublishChart[];
  pageFilterColumns: string[];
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
    charts: parsedCharts,
    pageFilterColumns,
  };
}

function _computePreviewPlan({
  options,
  inputs,
}: Readonly<{
  options: Readonly<
    Pick<
      ComputePublishPlanOptions,
      | "hasUnsafeCharts"
      | "canPlanCharts"
      | "settings"
      | "verifiedMaps"
      | "chartDerivedDatasets"
      | "mapDerivedDatasets"
    >
  >;
  inputs: ReturnType<typeof _buildPlanInputs>;
}>): PublishDatasetsPlan | undefined {
  if (
    options.hasUnsafeCharts ||
    !options.canPlanCharts ||
    options.settings === undefined
  ) {
    return undefined;
  }
  return planPublishDatasets({
    ...inputs,
    maps: options.verifiedMaps ?? EMPTY_MAPS,
    derivedDatasets:
      options.verifiedMaps === undefined
        ? options.chartDerivedDatasets
        : [...options.chartDerivedDatasets, ...options.mapDerivedDatasets],
    settings: options.settings,
  });
}

function usePublishPlanInputs(options: Readonly<ComputePublishPlanOptions>) {
  const columnsByDataset = useMemo(() => {
    return makeBucketRecord(
      [...(options.chartColumns ?? []), ...(options.mapColumns ?? [])],
      { key: "datasetId" },
    );
  }, [options.chartColumns, options.mapColumns]);
  const inputs = useMemo(() => {
    return _buildPlanInputs({
      chartDatasets: options.chartDatasets,
      columnsByDataset,
      parsedCharts: options.parsedCharts,
      pageFilterColumns: options.pageFilterColumns,
    });
  }, [
    options.chartDatasets,
    columnsByDataset,
    options.parsedCharts,
    options.pageFilterColumns,
  ]);
  return { columnsByDataset, inputs };
}

function usePreviewPlan({
  options,
  inputs,
}: Readonly<{
  options: Readonly<ComputePublishPlanOptions>;
  inputs: ReturnType<typeof _buildPlanInputs>;
}>): PublishDatasetsPlan | undefined {
  const {
    hasUnsafeCharts,
    canPlanCharts,
    settings,
    verifiedMaps,
    chartDerivedDatasets,
    mapDerivedDatasets,
  } = options;
  return useMemo(() => {
    return _computePreviewPlan({
      options: {
        hasUnsafeCharts,
        canPlanCharts,
        settings,
        verifiedMaps,
        chartDerivedDatasets,
        mapDerivedDatasets,
      },
      inputs,
    });
  }, [
    hasUnsafeCharts,
    canPlanCharts,
    settings,
    verifiedMaps,
    chartDerivedDatasets,
    mapDerivedDatasets,
    inputs,
  ]);
}

/** Computes the publish plan preview and editable dataset slices. */
export function useComputePublishPlanResult(
  options: Readonly<ComputePublishPlanOptions>,
): {
  plan: PublishDatasetsPlan | undefined;
  chartPlan: PublishDatasetsPlan | undefined;
  sliceDatasets: PublishSliceDataset[];
} {
  const { columnsByDataset, inputs } = usePublishPlanInputs(options);
  const preview = usePreviewPlan({ options, inputs });
  const defaultPlan = useMemo(() => {
    return planPublishDatasets({
      ...inputs,
      maps: EMPTY_MAPS,
      settings: PublishSettings.makeEmpty(),
    });
  }, [inputs]);
  const sliceDatasets = useMemo(() => {
    return _buildSliceDatasets({
      chartColumnsLoaded: options.chartColumns !== undefined,
      mapColumnsLoaded: options.mapColumns !== undefined,
      datasets: inputs.datasets,
      defaultPlan,
      columnsByDataset,
      mapOnlyDatasets: options.mapOnlyDatasets,
    });
  }, [
    options.chartColumns,
    options.mapColumns,
    inputs.datasets,
    defaultPlan,
    columnsByDataset,
    options.mapOnlyDatasets,
  ]);
  return {
    plan: options.verifiedMaps === undefined ? undefined : preview,
    chartPlan: options.verifiedMaps === undefined ? preview : undefined,
    sliceDatasets,
  };
}
