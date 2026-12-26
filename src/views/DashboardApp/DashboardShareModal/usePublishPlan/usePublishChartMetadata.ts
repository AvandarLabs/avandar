import { isPlainObject, prop } from "@avandar/utils";
import { useMemo } from "react";
import { collectDataVizNodes } from "@/clients/dashboards/findDashboardTile/findDashboardTile";
import { getDatasetIdsFromDashboardConfig } from "@/clients/dashboards/getDatasetIdsFromDashboardConfig/getDatasetIdsFromDashboardConfig";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { UseQueryResultTuple } from "@avandar/query-hooks";

/** A chart referenced by a publish preview issue. */
export type PreviewChart = {
  blockId: string;
  name: string | undefined;
};

const CHART_METADATA_FRESHNESS = {
  refetchOnMount: "always",
  staleTime: 0,
} as const;

/** Queries dataset columns for publish planning. */
export function usePublishDatasetColumns({
  workspaceId,
  datasetIds,
  verifyOnMount = false,
}: Readonly<{
  workspaceId: Dashboard.T["workspaceId"];
  datasetIds: Dataset.Id[];
  verifyOnMount?: boolean;
}>): UseQueryResultTuple<DatasetColumn.T[]> {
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

function _getChartsWithMissingDatasets({
  config,
  missingDatasetIds,
}: Readonly<{
  config: Dashboard.T["config"];
  missingDatasetIds: ReadonlySet<string>;
}>): PreviewChart[] {
  if (missingDatasetIds.size === 0) {
    return [];
  }
  const charts = collectDataVizNodes(config).reduce((acc, tile) => {
    const blockId = tile.props["id"];
    if (typeof blockId !== "string" || acc.has(blockId)) {
      return acc;
    }
    const referencesMissingDataset = getDatasetIdsFromDashboardConfig(
      tile,
    ).some((id) => {
      return missingDatasetIds.has(id);
    });
    if (!referencesMissingDataset) {
      return acc;
    }
    const query = tile.props["nlQuery"];
    const prompt = isPlainObject(query) ? query["prompt"] : undefined;
    acc.set(blockId, {
      blockId,
      name:
        typeof prompt === "string" && prompt.trim() !== "" ? prompt : undefined,
    });
    return acc;
  }, new Map<string, PreviewChart>());
  return [...charts.values()];
}

function _getMissingDatasetIds({
  chartDatasetIds,
  chartDatasets,
}: Readonly<{
  chartDatasetIds: readonly Dataset.Id[];
  chartDatasets: ReadonlyArray<{ id: Dataset.Id }> | undefined;
}>): Set<Dataset.Id> {
  const availableIds = new Set((chartDatasets ?? []).map(prop("id")));
  return new Set(
    chartDatasetIds.filter((id) => {
      return !availableIds.has(id);
    }),
  );
}

type ChartMetadataResultOptions = {
  hasChartDatasets: boolean;
  chartDatasets: readonly Dataset.T[] | undefined;
  chartColumns: ReturnType<typeof usePublishDatasetColumns>[0];
  datasetsQuery: { isError: boolean; refetch: () => Promise<unknown> };
  chartColumnsQuery: ReturnType<typeof usePublishDatasetColumns>[2];
  isCheckingChartMetadata: boolean;
  hasVerifiedMissingDatasets: boolean;
  missingDatasetIds: ReadonlySet<Dataset.Id>;
  chartsWithMissingDatasets: readonly PreviewChart[];
};

function _buildChartMetadataResult(
  options: Readonly<ChartMetadataResultOptions>,
) {
  const {
    hasChartDatasets,
    chartDatasets,
    chartColumns,
    datasetsQuery,
    chartColumnsQuery,
    isCheckingChartMetadata,
    hasVerifiedMissingDatasets,
    missingDatasetIds,
    chartsWithMissingDatasets,
  } = options;
  const failedDatasets =
    hasChartDatasets && (datasetsQuery.isError || hasVerifiedMissingDatasets);
  const failedChartColumns = hasChartDatasets && chartColumnsQuery.isError;
  return {
    chartDatasets,
    chartColumns,
    datasetsQuery,
    chartColumnsQuery,
    isCheckingChartMetadata,
    chartsWithMissingDatasets,
    failedDatasets,
    failedChartColumns,
    canPlanCharts:
      !isCheckingChartMetadata &&
      !failedDatasets &&
      !failedChartColumns &&
      missingDatasetIds.size === 0 &&
      (!hasChartDatasets || chartColumns !== undefined),
  };
}

function useMissingChartDatasets({
  config,
  chartDatasetIds,
  chartDatasets,
  datasetsQuery,
}: Readonly<{
  config: Dashboard.T["config"];
  chartDatasetIds: readonly Dataset.Id[];
  chartDatasets: readonly Dataset.T[] | undefined;
  datasetsQuery: { isSuccess: boolean; fetchStatus: string };
}>) {
  const missingDatasetIds = useMemo(() => {
    return _getMissingDatasetIds({ chartDatasetIds, chartDatasets });
  }, [chartDatasetIds, chartDatasets]);
  const hasVerifiedMissingDatasets =
    datasetsQuery.isSuccess &&
    datasetsQuery.fetchStatus === "idle" &&
    missingDatasetIds.size > 0;
  const chartsWithMissingDatasets = useMemo(() => {
    return hasVerifiedMissingDatasets
      ? _getChartsWithMissingDatasets({ config, missingDatasetIds })
      : [];
  }, [hasVerifiedMissingDatasets, config, missingDatasetIds]);
  return {
    missingDatasetIds,
    hasVerifiedMissingDatasets,
    chartsWithMissingDatasets,
  };
}

/** Loads chart datasets and columns needed to plan a dashboard publish. */
export function usePublishChartMetadata({
  config,
  workspaceId,
  chartDatasetIds,
}: Readonly<{
  config: Dashboard.T["config"];
  workspaceId: Dashboard.T["workspaceId"];
  chartDatasetIds: Dataset.Id[];
}>): ReturnType<typeof _buildChartMetadataResult> {
  const hasChartDatasets = chartDatasetIds.length > 0;
  const [chartDatasets, , datasetsQuery] = DatasetClient.useGetAll({
    where: { id: { in: chartDatasetIds }, workspace_id: { eq: workspaceId } },
    useQueryOptions: { enabled: hasChartDatasets, ...CHART_METADATA_FRESHNESS },
  });
  const [chartColumns, , chartColumnsQuery] = usePublishDatasetColumns({
    workspaceId,
    datasetIds: chartDatasetIds,
    verifyOnMount: true,
  });
  const isCheckingChartMetadata =
    hasChartDatasets &&
    (datasetsQuery.fetchStatus !== "idle" ||
      chartColumnsQuery.fetchStatus !== "idle");
  const missingCharts = useMissingChartDatasets({
    config,
    chartDatasetIds,
    chartDatasets,
    datasetsQuery,
  });
  return _buildChartMetadataResult({
    hasChartDatasets,
    chartDatasets,
    chartColumns,
    datasetsQuery,
    chartColumnsQuery,
    isCheckingChartMetadata,
    ...missingCharts,
  });
}
