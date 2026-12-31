import { useQuery } from "@avandar/query-hooks";
import { useMemo } from "react";
import { getDatasetIdsFromDataPageConfig } from "@/clients/dataPages/getDatasetIdsFromDataPageConfig/getDatasetIdsFromDataPageConfig";
import { LocalPublicDatasetRawDataClient } from "@/clients/datasets/LocalPublicDatasetRawDataClient/LocalPublicDatasetRawDataClient";
import { SnapshotStorageUtils } from "@/clients/storage/PublicDatasetParquetStorageClient/SnapshotStorageUtils/SnapshotStorageUtils";
import { ALWAYS_REFETCH_ON_MOUNT } from "@/config/queryOptions.constants";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { UseQueryResultTuple } from "@avandar/query-hooks";

function _getDatasetIdsFromDataPage(
  dataPage: Readonly<DataPage.T> | undefined,
): Dataset.Id[] {
  return dataPage && dataPage.visibility !== "draft"
    ? (getDatasetIdsFromDataPageConfig(dataPage.config) as Dataset.Id[])
    : [];
}

type PublishedDatasetsQueryOptions = {
  dataPageId: DataPage.Id | undefined;
  datasetIds: readonly Dataset.Id[];
  snapshotRevision: string | undefined;
  visibility: DataPage.Visibility | undefined;
};

/** Whether the query has a published snapshot and datasets to load. */
function _isPublishedDatasetsQueryEnabled(
  options: Readonly<PublishedDatasetsQueryOptions>,
): boolean {
  return (
    !!options.dataPageId &&
    options.visibility !== undefined &&
    options.visibility !== "draft" &&
    !!options.snapshotRevision &&
    options.datasetIds.length > 0
  );
}

function usePublishedDatasetsQuery(
  options: Readonly<PublishedDatasetsQueryOptions>,
): UseQueryResultTuple<{ loadedDatasetIds: Dataset.Id[] } | undefined> {
  const { dataPageId, datasetIds, snapshotRevision, visibility } = options;
  const [loadDatasetsToMemory] =
    LocalPublicDatasetRawDataClient.useLoadDatasetsToMemory();

  return useQuery({
    queryKey: [
      "public-datasets",
      dataPageId,
      visibility,
      snapshotRevision,
      datasetIds,
    ],
    queryFn: async () => {
      if (
        !dataPageId ||
        !snapshotRevision ||
        !visibility ||
        visibility === "draft"
      ) {
        return;
      }
      return await loadDatasetsToMemory.async({
        bucket:
          SnapshotStorageUtils.getSnapshotBucketNameFromVisibility(visibility),
        dataPageId,
        datasetIds,
        snapshotRevision,
      });
    },
    enabled: _isPublishedDatasetsQueryEnabled(options),
    staleTime: 0,
    ...ALWAYS_REFETCH_ON_MOUNT,
  });
}

/**
 * Ensures published data page dataset dependencies are loaded into DuckDB.
 *
 * Draft data pages have no snapshot, so their blocks read live workspace data.
 */
export function useEnsurePublishedDataPageDatasets(
  dataPage: Readonly<DataPage.T> | undefined,
): { isLoadingDatasets: boolean; error: Error | undefined } {
  const dataPageId = dataPage?.id;
  const visibility = dataPage?.visibility;
  const snapshotRevision = dataPage?.snapshotRevision;
  const datasetIds = useMemo(() => {
    return _getDatasetIdsFromDataPage(dataPage);
  }, [dataPage]);
  const [, , loadingDatasetsQuery] = usePublishedDatasetsQuery({
    dataPageId,
    datasetIds,
    snapshotRevision,
    visibility,
  });

  return {
    isLoadingDatasets: loadingDatasetsQuery.isFetching,
    error: loadingDatasetsQuery.error ?? undefined,
  };
}
