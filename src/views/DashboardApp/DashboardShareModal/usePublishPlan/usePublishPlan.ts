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

type PublishPlanPreview = {
  plan: PublishDatasetsPlan | undefined;
  sliceDatasets: readonly PublishSliceDataset[];
  isLoading: boolean;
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
  const publishMaps = !areMapsNeeded || mapsQuery.isError ? EMPTY_MAPS : maps;
  const mapOnlyDatasets = useMemo(() => {
    return _getMapOnlyDatasets({
      maps: publishMaps ?? EMPTY_MAPS,
      chartDatasetIds,
      settings,
      savedSettings,
    });
  }, [publishMaps, chartDatasetIds, settings, savedSettings]);

  const [chartDatasets, areDatasetsLoading] = DatasetClient.useGetAll({
    where: { id: { in: chartDatasetIds }, workspace_id: { eq: workspaceId } },
    useQueryOptions: { enabled: chartDatasetIds.length > 0 },
  });
  const columnDatasetIds = useMemo(() => {
    return [...chartDatasetIds, ...mapOnlyDatasets.keys()];
  }, [chartDatasetIds, mapOnlyDatasets]);
  const [columns, areColumnsLoading] = DatasetColumnClient.useGetAll({
    where: {
      dataset_id: { in: columnDatasetIds },
      workspace_id: { eq: workspaceId },
    },
    useQueryOptions: { enabled: columnDatasetIds.length > 0 },
  });
  const isLoading =
    (areMapsNeeded && mapsQuery.isLoading) ||
    areDatasetsLoading ||
    areColumnsLoading;

  return useMemo(() => {
    if (
      publishMaps === undefined ||
      (chartDatasetIds.length > 0 && chartDatasets === undefined) ||
      (columnDatasetIds.length > 0 && columns === undefined)
    ) {
      return { plan: undefined, sliceDatasets: [], isLoading };
    }
    const columnsByDataset = makeBucketRecord(columns ?? [], {
      key: "datasetId",
    });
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
      settings === undefined
        ? undefined
        : planPublishDatasets({ ...inputs, maps: publishMaps, settings });
    const defaultPlan = planPublishDatasets({
      ...inputs,
      maps: EMPTY_MAPS,
      settings: PublishSettings.makeEmpty(),
    });
    const sliceDatasets = datasets.map(({ id, name }): PublishSliceDataset => {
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
    for (const [id, name] of mapOnlyDatasets) {
      sliceDatasets.push({
        id,
        name,
        columns: columnsByDataset[id] ?? [],
        queriedColumns: [],
        treatAsAllColumns: true,
      });
    }
    return { plan, sliceDatasets, isLoading };
  }, [
    publishMaps,
    chartDatasetIds,
    chartDatasets,
    columnDatasetIds,
    columns,
    config,
    settings,
    mapOnlyDatasets,
    isLoading,
  ]);
}
