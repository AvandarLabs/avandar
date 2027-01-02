import { where } from "@avandar/utils";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { GeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
import { GeocodingAllowanceClient } from "@/clients/datasets/GeocodingAllowanceClient/GeocodingAllowanceClient";
import { getDatasetIdsFromQueryKey } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/locationSnapshotState";
import { isDatasetRowQueryKey } from "@/views/DataManagerApp/DatasetMetaView/invalidateDatasetRowQueries/isDatasetRowQueryKey";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { QueryFilters } from "@tanstack/react-query";

/** The queries that read one dataset's own records, by what they read. */
type LocatedDatasetRecordFilters = Readonly<
  Record<"found" | "settings" | "columns" | "dataset", QueryFilters>
>;

/**
 * The queries behind a dataset's found locations, location settings, columns,
 * and its own record. Queries over several datasets share one column list, so
 * every list that names this dataset, or names none, is included.
 */
export function getLocatedDatasetRecordFilters(
  datasetId: Dataset.Id,
): LocatedDatasetRecordFilters {
  return {
    found: {
      queryKey: GeocodedAddressClient.QueryKeys.getAllByDatasetId({
        datasetId,
      }),
      exact: true,
    },
    settings: {
      queryKey: DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
        datasetId,
      }),
      exact: true,
    },
    columns: {
      queryKey: DatasetColumnClient.QueryKeys.getAll(),
      predicate: ({ queryKey }) => {
        const namedIds = getDatasetIdsFromQueryKey(queryKey);
        return namedIds.length === 0 || namedIds.includes(datasetId);
      },
    },
    dataset: {
      queryKey: DatasetClient.QueryKeys.getById({ id: datasetId }),
      exact: true,
    },
  };
}

/** The list a check of who can read a workspace's datasets is answered from. */
export function getDatasetAccessFilter(
  workspaceId: Workspace.Id,
): QueryFilters {
  return {
    queryKey: DatasetClient.QueryKeys.getAll(
      where("workspace_id", "eq", workspaceId),
    ),
    exact: true,
  };
}

/**
 * What the workspace's maps read, and the lookups it has left this month. The
 * feature list and count keys start with their own name.
 */
export function getWorkspaceLocationFilters(
  workspaceId: Workspace.Id,
): readonly QueryFilters[] {
  return [
    { queryKey: [workspaceId, "mapLayerData"] },
    { queryKey: ["mapLayerFeatureList", workspaceId] },
    { queryKey: ["mapLayerFeatureCount", workspaceId] },
    { queryKey: ["mapTimeExtent", workspaceId] },
    {
      queryKey: GeocodingAllowanceClient.QueryKeys.get({ workspaceId }),
      exact: true,
    },
  ];
}

/** Every query over dataset rows, whichever dataset its key names. */
export const DATASET_ROW_FILTER: QueryFilters = {
  predicate: ({ queryKey }) => {
    return isDatasetRowQueryKey(queryKey);
  },
};
