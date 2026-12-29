import { getIsOnline } from "@avandar/browser-utils";
import { where } from "@avandar/utils";
import { makePrincipalKeyFromWorkspaceSession } from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { isDesktop } from "$/platform/isDesktop";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { forgetVirtualDatasetRecords } from "@/clients/datasets/source-datasets/forgetVirtualDatasetRecords/forgetVirtualDatasetRecords";
import { syncCachedVirtualDatasetRecords } from "@/clients/datasets/source-datasets/syncCachedVirtualDatasetRecords/syncCachedVirtualDatasetRecords";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { DexieRelationCacheEviction } from "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCacheEviction/DexieRelationCacheEviction";
import { getDatasetIdsBuiltFrom } from "@/lib/datasets/getDatasetIdsBuiltFrom/getDatasetIdsBuiltFrom";
import { Logger } from "@/utils/Logger";
import { clearCachedDatasetRows } from "@/views/DataManagerApp/DatasetMetaView/clearCachedDatasetRows";
import { invalidateDatasetRowQueries } from "@/views/DataManagerApp/DatasetMetaView/invalidateDatasetRowQueries/invalidateDatasetRowQueries";
import { invalidateMapLayerDataQueries } from "@/views/GisApp/layers/invalidateMapLayerDataQueries/invalidateMapLayerDataQueries";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { QueryClient } from "@tanstack/react-query";

async function _getWorkspaceVirtualDatasetIds(options: {
  queryClient: QueryClient;
  workspaceId: Workspace.Id;
}): Promise<{ ids: Dataset.Id[]; isAvailable: boolean }> {
  const { queryClient, workspaceId } = options;
  const inWorkspace = where("workspace_id", "eq", workspaceId);
  const queryKey = DatasetClient.QueryKeys.getAll(inWorkspace);
  try {
    let datasets = queryClient.getQueryData<Dataset.T[]>(queryKey);
    if (datasets === undefined) {
      if (
        !getIsOnline() ||
        queryClient.getQueryState(queryKey)?.fetchStatus === "paused"
      ) {
        return { ids: [], isAvailable: false };
      }
      datasets = await DatasetClient.withCache(queryClient)
        .withEnsureQueryData()
        .getAll(inWorkspace);
    }
    return {
      ids: datasets
        .filter((dataset) => {
          return dataset.sourceType === "virtual";
        })
        .map((dataset) => {
          return dataset.id;
        }),
      isAvailable: true,
    };
  } catch {
    return { ids: [], isAvailable: false };
  }
}

async function _getPersistedVirtualDatasetIds(options: {
  workspaceId: Workspace.Id;
  userId: User.Id;
}): Promise<{ ids: Dataset.Id[]; isAvailable: boolean }> {
  const { workspaceId, userId } = options;
  try {
    const ids =
      await DexieRelationCacheEviction.getVirtualDatasetIdsFromPrincipal(
        makePrincipalKeyFromWorkspaceSession({ workspaceId, userId }),
      );
    return { ids, isAvailable: true };
  } catch {
    return { ids: [], isAvailable: false };
  }
}

async function _resolveDerivedDatasetIds(options: {
  queryClient: QueryClient;
  datasetId: Dataset.Id;
  userId: User.Id;
  workspaceId: Workspace.Id;
}): Promise<{
  derivedDatasetIds: Dataset.Id[];
  savedRecord: VirtualDataset.T | undefined;
  rethrowError?: unknown;
  shouldRethrow: boolean;
}> {
  const { queryClient, datasetId, userId, workspaceId } = options;
  try {
    const virtualDatasets = await VirtualDatasetClient.getAll(
      where("workspace_id", "eq", workspaceId),
    );
    return {
      derivedDatasetIds: getDatasetIdsBuiltFrom({ datasetId, virtualDatasets }),
      savedRecord: virtualDatasets.find((record) => {
        return record.datasetId === datasetId;
      }),
      shouldRethrow: false,
    };
  } catch (error) {
    Logger.error(error);
    const [workspace, persisted] = await Promise.all([
      _getWorkspaceVirtualDatasetIds({ queryClient, workspaceId }),
      _getPersistedVirtualDatasetIds({ workspaceId, userId }),
    ]);
    const derivedDatasetIds = [
      ...new Set([...workspace.ids, ...persisted.ids]),
    ].filter((id) => {
      return id !== datasetId;
    });
    const shouldRethrow = !workspace.isAvailable || !persisted.isAvailable;
    return {
      derivedDatasetIds,
      savedRecord: undefined,
      rethrowError: error,
      shouldRethrow,
    };
  }
}

type ClearVirtualDatasetCachesOptions = {
  queryClient: QueryClient;
  datasetId: Dataset.Id;
  userId: User.Id;
  workspaceId: Workspace.Id;
  savedVirtualDataset?: VirtualDataset.T;
};

function _hasPausedSavedRecord(options: {
  queryClient: QueryClient;
  datasetId: Dataset.Id;
}): boolean {
  return options.queryClient
    .getQueryCache()
    .findAll({
      queryKey: [VirtualDatasetClient.getClientName()],
      fetchStatus: "paused",
    })
    .some((query) => {
      const data: unknown = query.state.data;
      const records = Array.isArray(data) ? data : [data];
      return records.some((record: unknown) => {
        return (
          record !== null &&
          typeof record === "object" &&
          "datasetId" in record &&
          record.datasetId === options.datasetId
        );
      });
    });
}

/**
 * Clears cached rows for a saved virtual dataset and datasets built from it,
 * then invalidates row queries. Throws if a required cache source is
 * unavailable.
 */
export async function clearVirtualDatasetCaches(
  options: Readonly<ClearVirtualDatasetCachesOptions>,
): Promise<void> {
  const { queryClient, datasetId, userId, workspaceId } = options;
  await forgetVirtualDatasetRecords(queryClient, {
    datasetIds: [datasetId],
    workspaceId,
    localRecords: isDesktop(),
  });
  const { derivedDatasetIds, savedRecord, rethrowError, shouldRethrow } =
    await _resolveDerivedDatasetIds({
      queryClient,
      datasetId,
      userId,
      workspaceId,
    });
  const recordToSync = savedRecord ?? options.savedVirtualDataset;
  if (recordToSync !== undefined && typeof recordToSync.rawSql === "string") {
    syncCachedVirtualDatasetRecords(queryClient, [recordToSync]);
  }
  const hasUnsyncedPausedRecord =
    recordToSync === undefined &&
    _hasPausedSavedRecord({ queryClient, datasetId });
  await clearCachedDatasetRows({
    datasetId,
    userId,
    workspaceId,
    derivedDatasetIds,
  });
  await Promise.all([
    invalidateDatasetRowQueries(queryClient),
    invalidateMapLayerDataQueries(queryClient),
  ]);
  if (shouldRethrow || hasUnsyncedPausedRecord) {
    throw (
      rethrowError ??
      new Error("Saved virtual SQL is unavailable for a paused query")
    );
  }
}
