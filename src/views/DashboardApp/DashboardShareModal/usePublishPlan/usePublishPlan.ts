import { useQuery } from "@avandar/query-hooks";
import { isPlainObject, makeBucketRecord, prop } from "@avandar/utils";
import { useMemo } from "react";
import { planPublishDatasets } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { loadPublishMaps } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapReads";
import { DashboardSliceBuilder } from "@/clients/dashboards/DashboardSliceBuilder/DashboardSliceBuilder";
import { collectDataVizNodes } from "@/clients/dashboards/findDashboardTile/findDashboardTile";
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

type PreviewChart = {
  blockId: string;
  name: string | undefined;
};

/** Identifies the inputs that need attention before a dashboard can be published. */
export type PublishPreviewIssue =
  | { kind: "chart_data" }
  | { kind: "missing_chart_datasets"; charts: readonly PreviewChart[] }
  | { kind: "map_data"; error: unknown };

type PublishPlanPreview = {
  /** Validated plan used by the publish action. */
  plan: PublishDatasetsPlan | undefined;
  /** Chart messages available while required map inputs are unverified. */
  chartPlan: PublishDatasetsPlan | undefined;
  sliceDatasets: readonly PublishSliceDataset[];
  isLoading: boolean;
  issue: PublishPreviewIssue | undefined;
  retry: () => void;
  mapEditorColumnsStatus: "loading" | "failed" | "ready";
  retryMapEditorColumns: () => void;
};

const EMPTY_MAPS: readonly PublishMap[] = [];
const CHART_METADATA_FRESHNESS = { refetchOnMount: "always", staleTime: 0 } as const;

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

function _getChartsWithMissingDatasets(
  config: Dashboard.T["config"],
  missingDatasetIds: ReadonlySet<string>,
): PreviewChart[] {
  if (missingDatasetIds.size === 0) {
    return [];
  }
  const charts = new Map<string, PreviewChart>();
  for (const tile of collectDataVizNodes(config)) {
    const blockId = tile.props["id"];
    if (typeof blockId !== "string" || charts.has(blockId)) {
      continue;
    }
    const referencesMissingDataset = getDatasetIdsFromDashboardConfig(tile).some((id) => {
      return missingDatasetIds.has(id);
    });
    if (!referencesMissingDataset) {
      continue;
    }
    const query = tile.props["nlQuery"];
    const prompt = isPlainObject(query) ? query["prompt"] : undefined;
    charts.set(blockId, {
      blockId,
      name: typeof prompt === "string" && prompt.trim() !== "" ? prompt : undefined,
    });
  }
  return [...charts.values()];
}

function usePublishDatasetColumns({
  workspaceId,
  datasetIds,
  verifyOnMount = false,
}: Readonly<{
  workspaceId: Dashboard.T["workspaceId"];
  datasetIds: Dataset.Id[];
  verifyOnMount?: boolean;
}>): ReturnType<typeof DatasetColumnClient.useGetAll> {
  return DatasetColumnClient.useGetAll({
    where: {
      dataset_id: { in: datasetIds },
      workspace_id: { eq: workspaceId },
    },
    useQueryOptions: {
      enabled: datasetIds.length > 0,
      ...(verifyOnMount ? CHART_METADATA_FRESHNESS : {}),
    },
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
    staleTime: 0,
    gcTime: 0,
    meta: { persist: false },
  });
  const isCheckingMaps = areMapsNeeded && mapsQuery.fetchStatus !== "idle";
  const verifiedMaps = !areMapsNeeded
    ? EMPTY_MAPS
    : mapsQuery.isSuccess && !isCheckingMaps
      ? maps
      : undefined;
  const mapOnlyDatasets = useMemo(() => {
    return _getMapOnlyDatasets({
      maps: areMapsNeeded ? maps ?? EMPTY_MAPS : EMPTY_MAPS,
      chartDatasetIds,
      settings,
      savedSettings,
    });
  }, [areMapsNeeded, maps, chartDatasetIds, settings, savedSettings]);

  const hasChartDatasets = chartDatasetIds.length > 0;
  const [chartDatasets, , datasetsQuery] =
    DatasetClient.useGetAll({
      where: { id: { in: chartDatasetIds }, workspace_id: { eq: workspaceId } },
      useQueryOptions: { enabled: hasChartDatasets, ...CHART_METADATA_FRESHNESS },
    });
  // Chart metadata stays available while a custom choice checks map inputs.
  const mapDatasetIds = useMemo(() => {
    return [...mapOnlyDatasets.keys()];
  }, [mapOnlyDatasets]);
  const [chartColumns, , chartColumnsQuery] = usePublishDatasetColumns({
    workspaceId,
    datasetIds: chartDatasetIds,
    verifyOnMount: true,
  });
  const [mapColumns, , mapColumnsQuery] = usePublishDatasetColumns({
    workspaceId,
    datasetIds: mapDatasetIds,
  });
  const isCheckingChartMetadata = hasChartDatasets &&
    (datasetsQuery.fetchStatus !== "idle" || chartColumnsQuery.fetchStatus !== "idle");
  const isLoading = isCheckingMaps || isCheckingChartMetadata;
  const missingDatasetIds = useMemo(() => {
    const availableIds = new Set((chartDatasets ?? []).map(prop("id")));
    return new Set(chartDatasetIds.filter((id) => !availableIds.has(id)));
  }, [chartDatasetIds, chartDatasets]);
  const hasVerifiedMissingDatasets =
    datasetsQuery.isSuccess && datasetsQuery.fetchStatus === "idle" && missingDatasetIds.size > 0;
  const chartsWithMissingDatasets = useMemo(() => {
    return hasVerifiedMissingDatasets
      ? _getChartsWithMissingDatasets(config, missingDatasetIds)
      : [];
  }, [hasVerifiedMissingDatasets, config, missingDatasetIds]);
  const failedDatasets = hasChartDatasets &&
    (datasetsQuery.isError || hasVerifiedMissingDatasets);
  const failedChartColumns = hasChartDatasets && chartColumnsQuery.isError;
  const failedMaps = areMapsNeeded && mapsQuery.isError;
  const failedMapColumns = mapDatasetIds.length > 0 && mapColumnsQuery.isError;
  const mapEditorColumnsStatus = failedMapColumns
    ? "failed"
    : mapDatasetIds.length > 0 && mapColumns === undefined
      ? "loading"
      : "ready";
  let issue: PublishPreviewIssue | undefined;
  if (chartsWithMissingDatasets.length > 0) {
    issue = { kind: "missing_chart_datasets", charts: chartsWithMissingDatasets };
  } else if (failedDatasets || failedChartColumns) {
    issue = { kind: "chart_data" };
  } else if (failedMaps) {
    issue = { kind: "map_data", error: mapsQuery.error };
  }
  const canPlanCharts =
    !isCheckingChartMetadata &&
    !failedDatasets &&
    !failedChartColumns &&
    missingDatasetIds.size === 0 &&
    (!hasChartDatasets || chartColumns !== undefined);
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
  };
  const retryMapEditorColumns = (): void => {
    void mapColumnsQuery.refetch();
  };

  const { plan, chartPlan, sliceDatasets } = useMemo(() => {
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
    // The same planner can describe the chart data while map validation runs.
    const preview = canPlanCharts && settings !== undefined
      ? planPublishDatasets({ ...inputs, maps: verifiedMaps ?? EMPTY_MAPS, settings })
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
        treatAsAllColumns: false,
        isMapOnly: true,
      });
    }
    return {
      plan: verifiedMaps === undefined ? undefined : preview,
      chartPlan: verifiedMaps === undefined ? preview : undefined,
      sliceDatasets,
    };
  }, [
    canPlanCharts,
    chartColumns,
    chartDatasets,
    config,
    mapColumns,
    mapOnlyDatasets,
    verifiedMaps,
    settings,
  ]);
  return {
    plan,
    chartPlan,
    sliceDatasets,
    isLoading,
    issue,
    retry,
    mapEditorColumnsStatus,
    retryMapEditorColumns,
  };
}
