import { prop, where } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { useMemo } from "react";
import { GlobalAppConfig } from "$/config/GlobalAppConfig";
import { webSaveErrorMessage } from "$/copy/webSaveErrorMessage";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import { DatasetSource } from "$/models/datasets/DatasetSource/DatasetSource";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { DatasetQueryClient } from "@/clients/datasets/DatasetQueryClient";
import { useDatasetColumnCodes } from "@/hooks/dataDictionaries/useDatasetColumnCodes/useDatasetColumnCodes";
import { useLinkedDatasets } from "@/hooks/datasets/useLinkedDatasets/useLinkedDatasets";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { isRefusedWebSaveError } from "@/utils/isRefusedWebSaveError/isRefusedWebSaveError";
import { Logger } from "@/utils/Logger";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import { useColumnsSectionMeta } from "@/views/DataManagerApp/DatasetMetaView/DatasetColumnCodes/useColumnsSectionMeta";
import { toColumnsInTableOrder } from "@/views/DataManagerApp/DatasetMetaView/toColumnsInTableOrder/toColumnsInTableOrder";
import { useDatasetCloudSync } from "@/views/DataManagerApp/DatasetMetaView/useDatasetCloudSync/useDatasetCloudSync";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { LinkedDataset } from "@/hooks/datasets/useLinkedDatasets/useLinkedDatasets";
import type { DatasetSourceRecord } from "@/views/DataManagerApp/DatasetMetaView/DatasetSourceRail";
import type {
  CloudSyncableDatasetSource,
  DatasetCloudSyncControl,
} from "@/views/DataManagerApp/DatasetMetaView/useDatasetCloudSync/useDatasetCloudSync";

/** Row count and column summary from `DatasetQueryClient`. */
export type DatasetMetaResult = NonNullable<
  ReturnType<typeof DatasetQueryClient.useGetDatasetMeta>[0]
>;

const META_QUERY_OPTIONS = {
  staleTime: Infinity,
  refetchOnMount: false,
  retry: false,
  refetchOnWindowFocus: false,
} as const;

/** Aggregated queries, derived state, and mutation for `DatasetMetaView`. */
export type DatasetMetaData = {
  datasetColumns: DatasetColumn.T[] | undefined;
  datasetColumnNames: string[];
  dateColumnNames: Set<string>;
  columnCodes: ReturnType<typeof useDatasetColumnCodes>;
  linkedDatasets: readonly LinkedDataset[];
  previewData: Array<Record<string, unknown>> | undefined;
  isLoadingPreviewData: boolean;
  isLoadingFullDataset: boolean;
  datasetMeta: DatasetMetaResult | undefined;
  isLoadingDatasetMeta: boolean;
  datasetWithColumnsAndSource: Dataset.T & {
    source: DatasetSourceRecord | undefined;
    columns: DatasetColumn.T[] | undefined;
  };
  cloudSync: DatasetCloudSyncControl | undefined;
  numColumns: number | undefined;
  columnsSectionMeta: string | undefined;
  updateDataset: ReturnType<typeof DatasetClient.useUpdate>[0];
  isUpdatePending: boolean;
};

function _buildDateColumnNames(
  datasetColumns: readonly DatasetColumn.T[] | undefined,
): Set<string> {
  // Temporal columns arrive from DuckDB as epoch milliseconds, so the grid
  // has to be told which ones to format.
  return new Set(
    (datasetColumns ?? [])
      .filter((column) => {
        return AvaDataType.isTemporal(column.dataType);
      })
      .map(prop("name")),
  );
}

function _getCloudSyncSource(
  source: DatasetSourceRecord | undefined,
): CloudSyncableDatasetSource | undefined {
  return source !== undefined && DatasetSource.canBeOfflineOnly(source)
    ? source
    : undefined;
}

function useDatasetMetaQueries(dataset: Dataset.T) {
  const workspace = useCurrentWorkspace();
  const [sourceDataset, isLoadingSourceDataset] =
    DatasetClient.useGetSourceDataset({
      datasetId: dataset.id,
      sourceType: dataset.sourceType,
    });
  const [previewData, isLoadingPreviewData] =
    DatasetQueryClient.useGetPreviewData({
      datasetId: dataset.id,
      numRows: GlobalAppConfig.dataManagerApp.maxPreviewRows,
      workspaceId: workspace.id,
    });
  const [unorderedDatasetColumns, isLoadingDatasetColumns] =
    DatasetColumnClient.useGetAll(where("dataset_id", "eq", dataset.id));
  const [datasetMeta, isLoadingDatasetMeta] =
    DatasetQueryClient.useGetDatasetMeta({
      datasetId: dataset.id,
      workspaceId: workspace.id,
      useQueryOptions: META_QUERY_OPTIONS,
    });
  const source =
    !isLoadingSourceDataset && sourceDataset ? sourceDataset : undefined;

  return {
    source,
    cloudSyncSource: _getCloudSyncSource(source),
    previewData,
    isLoadingPreviewData,
    unorderedDatasetColumns,
    isLoadingFullDataset: isLoadingPreviewData || isLoadingDatasetColumns,
    datasetMeta,
    isLoadingDatasetMeta,
  };
}

function useUpdateDatasetMutation(
  onDatasetSaved: (savedDataset: Dataset.T) => void,
) {
  const { t } = useLingui();
  return DatasetClient.useUpdate({
    queryToInvalidate: DatasetClient.QueryKeys.getAll(),
    onSuccess: (savedDataset) => {
      onDatasetSaved(savedDataset);
      notifySuccess(t`Dataset updated successfully!`);
    },
    onError: (error) => {
      Logger.error(error, { devMsg: "Updating a dataset failed" });
      notifyError(
        isRefusedWebSaveError(error)
          ? {
              title: t`Your change was not saved`,
              message: webSaveErrorMessage(error.reason),
            }
          : {
              title: t`We could not confirm that your change was saved`,
              message: t`Reload the page to see what was saved, then make the change again if it is missing.`,
            },
      );
    },
  });
}

type OrderedDatasetColumns = Pick<
  DatasetMetaData,
  "datasetColumns" | "columnCodes" | "dateColumnNames"
>;

/** Puts the columns of a dataset in table order and numbers them. */
function useOrderedDatasetColumns({
  datasetId,
  unorderedColumns,
}: Readonly<{
  datasetId: Dataset.Id;
  unorderedColumns: ReturnType<
    typeof useDatasetMetaQueries
  >["unorderedDatasetColumns"];
}>): OrderedDatasetColumns {
  const datasetColumns = useMemo(() => {
    return toColumnsInTableOrder(unorderedColumns);
  }, [unorderedColumns]);
  const columnCodes = useDatasetColumnCodes({
    datasetId,
    columns: datasetColumns,
  });
  const dateColumnNames = useMemo(() => {
    return _buildDateColumnNames(datasetColumns);
  }, [datasetColumns]);
  return { datasetColumns, columnCodes, dateColumnNames };
}

/**
 * Loads the dataset's source record, columns, preview rows, summary metadata,
 * dictionary bindings, linked datasets, and update mutation for
 * `DatasetMetaView`. `onDatasetSaved` receives the record that each save
 * returns, which the next edit has to name.
 */
export function useDatasetMetaData({
  dataset,
  onDatasetSaved,
}: Readonly<{
  dataset: Dataset.T;
  onDatasetSaved: (savedDataset: Dataset.T) => void;
}>): DatasetMetaData {
  const queries = useDatasetMetaQueries(dataset);
  const { datasetColumns, columnCodes, dateColumnNames } =
    useOrderedDatasetColumns({
      datasetId: dataset.id,
      unorderedColumns: queries.unorderedDatasetColumns,
    });
  const { linkedDatasets } = useLinkedDatasets(dataset.id);
  const [updateDataset, isUpdatePending] =
    useUpdateDatasetMutation(onDatasetSaved);
  const datasetWithColumnsAndSource = useMemo(() => {
    return { ...dataset, source: queries.source, columns: datasetColumns };
  }, [dataset, datasetColumns, queries.source]);
  const cloudSync = useDatasetCloudSync(queries.cloudSyncSource);
  const numColumns =
    datasetColumns?.length ?? queries.datasetMeta?.columns.length;
  const columnsSectionMeta = useColumnsSectionMeta({
    columnCount: numColumns,
    columnCodes: columnCodes.byColumnId,
  });

  return {
    datasetColumns,
    datasetColumnNames: datasetColumns?.map(prop("name")) ?? [],
    dateColumnNames,
    columnCodes,
    linkedDatasets,
    previewData: queries.previewData,
    isLoadingPreviewData: queries.isLoadingPreviewData,
    isLoadingFullDataset: queries.isLoadingFullDataset,
    datasetMeta: queries.datasetMeta,
    isLoadingDatasetMeta: queries.isLoadingDatasetMeta,
    datasetWithColumnsAndSource,
    cloudSync,
    numColumns,
    columnsSectionMeta,
    updateDataset,
    isUpdatePending,
  };
}
