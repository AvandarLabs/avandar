import { prop } from "@avandar/utils";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { Workspace } from "$/models/Workspace/Workspace";

type LocatedDatasetQueryOptions = Readonly<{
  datasetIds: readonly Dataset.Id[];
  workspaceId: Workspace.Id;
}>;

type BuildRequiredLocationOutputsOptions = Readonly<{
  bindings: readonly DatasetGeocodingBinding.T[];
  columns: readonly DatasetColumn.T[];
}>;

function _indexColumnsByDatasetAndId(
  columns: readonly DatasetColumn.T[],
): Map<Dataset.Id, Map<DatasetColumn.Id, DatasetColumn.T>> {
  const byDatasetId = new Map<
    Dataset.Id,
    Map<DatasetColumn.Id, DatasetColumn.T>
  >();
  columns.forEach((column) => {
    const existing = byDatasetId.get(column.datasetId);
    if (existing !== undefined) {
      existing.set(column.id, column);
      return;
    }
    byDatasetId.set(column.datasetId, new Map([[column.id, column]]));
  });
  return byDatasetId;
}

function _getDistinctOutputIdsForBinding(
  binding: DatasetGeocodingBinding.T,
): readonly DatasetColumn.Id[] {
  const outputIds = [
    binding.latitudeColumnId,
    binding.longitudeColumnId,
    binding.matchColumnId,
  ];
  const hasDistinctIds =
    outputIds.every((columnId) => {
      return typeof columnId === "string" && columnId.trim().length > 0;
    }) && new Set(outputIds).size === 3;
  if (!hasDistinctIds) {
    throw new Error(
      `Cannot publish: located dataset "${binding.datasetId}" has invalid location output column bindings.`,
    );
  }
  return outputIds;
}

function _getDistinctOutputNames(
  options: Readonly<{
    datasetId: Dataset.Id;
    boundColumns: readonly DatasetColumn.T[];
  }>,
): readonly string[] {
  const outputNames = options.boundColumns.map((column) => {
    return column.name;
  });
  const hasDistinctNames =
    outputNames.every((name) => {
      return name.trim().length > 0;
    }) &&
    new Set(
      outputNames.map((name) => {
        return name.toLowerCase();
      }),
    ).size === 3;
  if (!hasDistinctNames) {
    throw new Error(
      `Cannot publish: located dataset "${options.datasetId}" has invalid location output column names.`,
    );
  }
  return Object.freeze(outputNames);
}

function _getRequiredOutputNamesForBinding(
  options: Readonly<{
    binding: DatasetGeocodingBinding.T;
    datasetColumnsById: Map<DatasetColumn.Id, DatasetColumn.T> | undefined;
  }>,
): readonly string[] {
  const { binding, datasetColumnsById } = options;
  const outputIds = _getDistinctOutputIdsForBinding(binding);
  const boundColumns = outputIds
    .map((columnId) => {
      return datasetColumnsById?.get(columnId);
    })
    .filter((column): column is DatasetColumn.T => {
      return column !== undefined;
    });
  if (boundColumns.length !== 3) {
    throw new Error(
      `Cannot publish: located dataset "${binding.datasetId}" is missing required location output columns.`,
    );
  }
  return _getDistinctOutputNames({
    datasetId: binding.datasetId,
    boundColumns,
  });
}

/**
 * Reads saved location settings rows for the given datasets in the workspace.
 * Read fresh, not from the query cache: publishing writes what visitors see
 * until the next publish. Settings the server refuses also end location
 * access, and settings read while access changed are withheld.
 *
 * Called by `preparePublishSnapshot` to mark located datasets as needing
 * workspace-query snapshots and to resolve their required output column IDs.
 */
export async function getLocatedDatasetBindings(
  options: LocatedDatasetQueryOptions,
): Promise<DatasetGeocodingBinding.T[]> {
  const uniqueDatasetIds = [...new Set(options.datasetIds)];
  if (uniqueDatasetIds.length === 0) {
    return [];
  }
  const isScopeCurrent =
    LocationReadScope.captureCurrentCheck(uniqueDatasetIds);
  const bindings = await LocationReadScope.runRefusableRead({
    datasetIds: uniqueDatasetIds,
    isScopeCurrent,
    read: () => {
      return DatasetGeocodingBindingClient.getAll({
        where: {
          dataset_id: { in: uniqueDatasetIds },
          workspace_id: { eq: options.workspaceId },
        },
      });
    },
  });
  if (!isScopeCurrent()) {
    throw new LocationReadScopeError("dataset-epoch-mismatch");
  }
  return bindings;
}

/**
 * Reads which of the given datasets have saved location settings in the
 * workspace.
 */
export async function getLocatedDatasetIds(
  options: LocatedDatasetQueryOptions,
): Promise<Dataset.Id[]> {
  const bindings = await getLocatedDatasetBindings(options);
  return [...new Set(bindings.map(prop("datasetId")))];
}

/**
 * Resolves each located dataset's three required location output column names
 * strictly by `DatasetColumn.Id`, failing closed if any bound column ID is
 * missing, duplicated, or maps to empty/colliding column names.
 */
export function buildRequiredLocationOutputsByDatasetId(
  options: BuildRequiredLocationOutputsOptions,
): Readonly<Record<string, readonly string[]>> {
  const columnsByDatasetId = _indexColumnsByDatasetAndId(options.columns);
  const outputsByDatasetId: Record<string, readonly string[]> = {};
  options.bindings.forEach((binding) => {
    const outputNames = _getRequiredOutputNamesForBinding({
      binding,
      datasetColumnsById: columnsByDatasetId.get(binding.datasetId),
    });
    const existing = outputsByDatasetId[binding.datasetId];
    if (
      existing !== undefined &&
      existing.join("\0") !== outputNames.join("\0")
    ) {
      throw new Error(
        `Cannot publish: located dataset "${binding.datasetId}" has conflicting location settings.`,
      );
    }
    outputsByDatasetId[binding.datasetId] = outputNames;
  });
  return Object.freeze(outputsByDatasetId);
}
