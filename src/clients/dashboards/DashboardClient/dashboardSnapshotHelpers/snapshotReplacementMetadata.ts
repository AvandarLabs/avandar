import { prop } from "@avandar/utils";
import {
  buildRequiredLocationOutputsByDatasetId,
  getLocatedDatasetBindings,
} from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/getLocatedDatasetIds";
import { DictionaryBindingClient } from "@/clients/dataDictionaries/DictionaryBindingClient";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { getColumnReplacementsFromColumns } from "@/clients/qetl/QueryMediator/relationLoading/getColumnReplacementsFromColumns/getColumnReplacementsFromColumns";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";

/** Snapshot replacement flags and required location outputs by dataset ID. */
export type SnapshotReplacementMetadata = Readonly<{
  datasetIdsWithColumnReplacements: ReadonlySet<Dataset.Id>;
  requiredLocationOutputsByDatasetId: Readonly<
    Record<string, readonly string[]>
  >;
}>;

/**
 * The datasets with a convert binding. Read fresh, not from the query cache:
 * publishing writes what visitors see until the next publish.
 */
async function _getConvertedDatasetIds(
  options: Readonly<{
    datasetIds: readonly Dataset.Id[];
    workspaceId: Dashboard.T["workspaceId"];
  }>,
): Promise<Dataset.Id[]> {
  if (options.datasetIds.length === 0) {
    return [];
  }
  const bindings = await LocationReadScope.runRefusableRead({
    datasetIds: options.datasetIds,
    read: () => {
      return DictionaryBindingClient.getAll({
        where: {
          dataset_id: { in: [...options.datasetIds] },
          mode: { eq: "convert" },
          workspace_id: { eq: options.workspaceId },
        },
      });
    },
  });
  return bindings.map(prop("datasetId"));
}

/**
 * Collects datasets whose stored Parquet differs from workspace query output
 * (renames, casts, dictionary conversions, or saved location settings) and
 * resolves required location output names strictly by column ID.
 */
export async function getSnapshotReplacementMetadata(
  options: Readonly<{
    columns: readonly DatasetColumn.T[];
    datasetIds: readonly Dataset.Id[];
    workspaceId: Dashboard.T["workspaceId"];
  }>,
): Promise<SnapshotReplacementMetadata> {
  const { columns, datasetIds, workspaceId } = options;
  const [convertedDatasetIds, locatedBindings] = await Promise.all([
    _getConvertedDatasetIds({ datasetIds, workspaceId }),
    getLocatedDatasetBindings({ datasetIds, workspaceId }),
  ]);
  const requiredLocationOutputsByDatasetId =
    buildRequiredLocationOutputsByDatasetId({
      bindings: locatedBindings,
      columns,
    });
  const locatedDatasetIds = locatedBindings.map(
    (binding: DatasetGeocodingBinding.T) => {
      return binding.datasetId;
    },
  );
  const datasetIdsWithColumnReplacements = new Set([
    ...columns
      .filter((column) => {
        return getColumnReplacementsFromColumns([column]).length > 0;
      })
      .map(prop("datasetId")),
    ...convertedDatasetIds,
    ...locatedDatasetIds,
  ]);
  return {
    datasetIdsWithColumnReplacements,
    requiredLocationOutputsByDatasetId,
  };
}
