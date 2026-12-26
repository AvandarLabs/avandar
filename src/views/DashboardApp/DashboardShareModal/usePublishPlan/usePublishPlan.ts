import { useQuery } from "@avandar/query-hooks";
import { makeBucketRecord, prop } from "@avandar/utils";
import { useMemo } from "react";
import { planPublishDatasets } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { loadPublishMaps } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReads";
import { DashboardSliceBuilder } from "@/clients/dashboards/DashboardSliceBuilder/DashboardSliceBuilder";
import { getDatasetIdsFromDashboardConfig } from "@/clients/dashboards/getDatasetIdsFromDashboardConfig/getDatasetIdsFromDashboardConfig";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type {
  PublishDatasetsPlan,
  PublishMap,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { PublishSliceDataset } from "@/views/DashboardApp/DashboardShareModal/PublishSliceSection/PublishSliceSection.types";

type Options = {
  dashboard: Dashboard.T;
  settings: PublishSettings.T | undefined;
  savedSettings: PublishSettings.T | undefined;
  targetVisibility: Dashboard.Visibility;
};

/** Identifies the inputs that need attention before a dashboard can be published. */
export type PublishPreviewIssue =
  | { kind: "chart_data" }
  | { kind: "map_data"; error: unknown };

type PublishPlanPreview = {
  plan: PublishDatasetsPlan | undefined;
  sliceDatasets: readonly PublishSliceDataset[];
  isLoading: boolean;
  issue: PublishPreviewIssue | undefined;
  retry: () => void;
};

const EMPTY_MAPS: readonly PublishMap[] = [];

function _getMapOnlyDatasets({
  maps,
  chartDatasetIds,
  settings,
  savedSettings,
}: Readonly<{
  maps: readonly PublishMap[];
  chartDatasetIds: readonly Dataset.Id[];
  settings: PublishSettings.T | undefined;
  savedSettings: PublishSettings.T | undefined;
}>): ReadonlyMap<Dataset.Id, string> {
  const mapOnlyDatasets = new Map<Dataset.Id, string>();
  const reads = maps.flatMap((map) => {
    return map.reads;
  });
  for (const { datasetId, datasetName } of reads) {
    if (
      !chartDatasetIds.includes(datasetId) &&
      (settings?.slices[datasetId]?.mode === "custom" ||
        savedSettings?.slices[datasetId]?.mode === "custom")
    ) {
      mapOnlyDatasets.set(datasetId, datasetName);
    }
  }
  return mapOnlyDatasets;
}

function usePublishDatasetColumns(
  workspaceId: Dashboard.T["workspaceId"],
  datasetIds: Dataset.Id[],
): ReturnType<typeof DatasetColumnClient.useGetAll> {
  return DatasetColumnClient.useGetAll({
    where: {
      dataset_id: { in: datasetIds },
      workspace_id: { eq: workspaceId },
    },
    useQueryOptions: { enabled: datasetIds.length > 0 },
  });
}

/** Previews publish validation and the editable dataset choices for the target audience. */
export function usePublishPlan(options: Readonly<Options>): PublishPlanPreview {
  const { dashboard, settings, savedSettings, targetVisibility } = options;
  const { config, workspaceId } = dashboard;
  const chartDatasetIds = useMemo(() => {
    return getDatasetIdsFromDashboardConfig(config) as Dataset.Id[];
  }, [config]);
  const areMapsNeeded =
    targetVisibility === "public" &&
    ((settings !== undefined && PublishSettings.hasLimits(settings)) ||
      (savedSettings !== undefined && PublishSettings.hasLimits(savedSettings)));
  const [maps, , mapsQuery] = useQuery({
    queryKey: ["publish-map-reads", dashboard],
    queryFn: async () => {
      return await loadPublishMaps({ dashboard, visibility: "public" });
    },
    enabled: areMapsNeeded,
    refetchOnMount: "always",
    gcTime: 0,
    meta: { persist: false },
  });
  const publishMaps = areMapsNeeded ? maps : EMPTY_MAPS;
  const mapOnlyDatasets = useMemo(() => {
    return _getMapOnlyDatasets({
      maps: publishMaps ?? EMPTY_MAPS,
      chartDatasetIds,
      settings,
      savedSettings,
    });
  }, [publishMaps, chartDatasetIds, settings, savedSettings]);

  const [chartDatasets, areDatasetsLoading, datasetsQuery] =
    DatasetClient.useGetAll({
      where: { id: { in: chartDatasetIds }, workspace_id: { eq: workspaceId } },
      useQueryOptions: { enabled: chartDatasetIds.length > 0 },
    });
  // Chart metadata stays available while a custom choice checks map inputs.
  const mapDatasetIds = useMemo(() => {
    return [...mapOnlyDatasets.keys()];
  }, [mapOnlyDatasets]);
  const [chartColumns, areChartColumnsLoading, chartColumnsQuery] =
    usePublishDatasetColumns(workspaceId, chartDatasetIds);
  const [mapColumns, areMapColumnsLoading, mapColumnsQuery] =
    usePublishDatasetColumns(workspaceId, mapDatasetIds);
  const isLoading =
    (areMapsNeeded && mapsQuery.isLoading) ||
    areDatasetsLoading ||
    areChartColumnsLoading ||
    areMapColumnsLoading;

  const hasChartDatasets = chartDatasetIds.length === 0 ||
    (chartDatasets !== undefined && chartDatasetIds.every((id) => {
      return chartDatasets.some((dataset) => dataset.id === id);
    }));
  const failedDatasets = chartDatasetIds.length > 0 &&
    (datasetsQuery.isError || (chartDatasets !== undefined && !hasChartDatasets));
  const failedChartColumns = chartDatasetIds.length > 0 && chartColumnsQuery.isError;
  const failedMaps = areMapsNeeded && mapsQuery.isError;
  const failedMapColumns = mapDatasetIds.length > 0 && mapColumnsQuery.isError;
  let issue: PublishPreviewIssue | undefined;
  if (failedDatasets || failedChartColumns) {
    issue = { kind: "chart_data" };
  } else if (failedMaps || failedMapColumns) {
    issue = {
      kind: "map_data",
      error: failedMaps ? mapsQuery.error : mapColumnsQuery.error,
    };
  }
  const canPlan = issue === undefined && hasChartDatasets &&
    (chartDatasetIds.length === 0 || chartColumns !== undefined) &&
    (mapDatasetIds.length === 0 || mapColumns !== undefined);
  const retry = (): void => {
    if (failedDatasets) {
      void datasetsQuery.refetch();
    }
    if (failedChartColumns) {
      void chartColumnsQuery.refetch();
    }
    if (failedMaps) {
      void mapsQuery.refetch();
    }
    if (failedMapColumns) {
      void mapColumnsQuery.refetch();
    }
  };

  const { plan, sliceDatasets } = useMemo(() => {
    const columnsByDataset = makeBucketRecord(
      [...(chartColumns ?? []), ...(mapColumns ?? [])],
      { key: "datasetId" },
    );
    const datasets = (chartDatasets ?? []).map(({ id, name }) => {
      return {
        id,
        name,
        availableColumns: (columnsByDataset[id] ?? []).map(prop("name")),
      };
    });
    const inputs = {
      datasets,
      charts: DashboardSliceBuilder.getPublishCharts({
        dashboardConfig: config,
        allDatasetIds: datasets.map(prop("id")),
      }),
      pageFilterColumns: DashboardSliceBuilder.getPageFilterColumns(config),
    };
    const plan =
      canPlan && settings !== undefined && publishMaps !== undefined
        ? planPublishDatasets({ ...inputs, maps: publishMaps, settings })
        : undefined;
    const defaultPlan = planPublishDatasets({
      ...inputs,
      maps: EMPTY_MAPS,
      settings: PublishSettings.makeEmpty(),
    });
    const sliceDatasets = (chartColumns === undefined ? [] : datasets).map(({ id, name }): PublishSliceDataset => {
      const defaultColumns = defaultPlan.datasets.find(({ datasetId }) => {
        return id === datasetId;
      })?.columns;
      return {
        id,
        name,
        columns: columnsByDataset[id] ?? [],
        queriedColumns: defaultColumns === "all" ? [] : defaultColumns ?? [],
        treatAsAllColumns: defaultColumns === "all",
      };
    });
    for (const [id, name] of mapColumns === undefined ? [] : mapOnlyDatasets) {
      sliceDatasets.push({
        id,
        name,
        columns: columnsByDataset[id] ?? [],
        queriedColumns: [],
        treatAsAllColumns: true,
      });
    }
    return { plan, sliceDatasets };
  }, [
    canPlan,
    chartColumns,
    chartDatasets,
    config,
    mapColumns,
    mapOnlyDatasets,
    publishMaps,
    settings,
  ]);
  return { plan, sliceDatasets, isLoading, issue, retry };
}
