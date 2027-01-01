import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { DuckDbLocationColumnNames } from "@/clients/DuckDbClient/duckDbClientOperations";

/**
 * Stored address input names and current output aliases needed to join a
 * dataset's found locations onto its loaded DuckDB views.
 */
export type DatasetLocationColumns = Readonly<{
  addressColumnOriginalNames: readonly string[];
  outputColumnNames: DuckDbLocationColumnNames;
}>;

function _indexScopedColumns(
  options: Readonly<{
    binding: Readonly<DatasetGeocodingBinding.T>;
    columns: ReadonlyArray<Readonly<DatasetColumn.T>>;
  }>,
): Map<string, Readonly<DatasetColumn.T>> {
  const { binding, columns } = options;
  return new Map(
    columns
      .filter((column) => {
        return (
          column.datasetId === binding.datasetId &&
          column.workspaceId === binding.workspaceId
        );
      })
      .map((column) => {
        return [column.id, column] as const;
      }),
  );
}

function _getAddressOriginalNames(
  options: Readonly<{
    addressColumnIds: readonly DatasetColumn.Id[];
    outputIds: ReadonlySet<string>;
    columnsById: ReadonlyMap<string, Readonly<DatasetColumn.T>>;
  }>,
): readonly string[] | undefined {
  const { addressColumnIds, outputIds, columnsById } = options;
  if (addressColumnIds.length === 0) {
    return undefined;
  }
  const seenInputIds = new Set<string>();
  const originalNames: string[] = [];
  const allPresent = addressColumnIds.every((columnId) => {
    if (outputIds.has(columnId) || seenInputIds.has(columnId)) {
      return false;
    }
    const column = columnsById.get(columnId);
    if (column === undefined) {
      return false;
    }
    seenInputIds.add(columnId);
    originalNames.push(column.originalName);
    return true;
  });
  return allPresent ? originalNames : undefined;
}

function _getOutputColumns(
  options: Readonly<{
    binding: Readonly<DatasetGeocodingBinding.T>;
    columnsById: ReadonlyMap<string, Readonly<DatasetColumn.T>>;
  }>,
):
  | Readonly<{
      outputIds: ReadonlySet<string>;
      outputColumnNames: DuckDbLocationColumnNames;
    }>
  | undefined {
  const { binding, columnsById } = options;
  const outputIds = new Set<string>([
    binding.latitudeColumnId,
    binding.longitudeColumnId,
    binding.matchColumnId,
  ]);
  if (outputIds.size !== 3) {
    return undefined;
  }
  const latitudeColumn = columnsById.get(binding.latitudeColumnId);
  const longitudeColumn = columnsById.get(binding.longitudeColumnId);
  const matchColumn = columnsById.get(binding.matchColumnId);
  if (
    latitudeColumn === undefined ||
    longitudeColumn === undefined ||
    matchColumn === undefined
  ) {
    return undefined;
  }
  return {
    outputIds,
    outputColumnNames: {
      latitude: latitudeColumn.name,
      longitude: longitudeColumn.name,
      locationMatch: matchColumn.name,
    },
  };
}

/**
 * Looks up a dataset's bound address input `originalName`s (in binding order)
 * and current output column `name`s strictly by column ID within the binding's
 * dataset and workspace. Returns `undefined` when any column is missing or
 * mismatched rather than shortening a broken binding or guessing by spelling.
 *
 * Used by dataset load and address collection paths to build SQL over stable
 * stored names and project the three location columns under current names.
 */
export function getDatasetLocationColumns(
  options: Readonly<{
    binding: Readonly<DatasetGeocodingBinding.T> | null | undefined;
    columns: ReadonlyArray<Readonly<DatasetColumn.T>>;
  }>,
): DatasetLocationColumns | undefined {
  const { binding, columns } = options;
  if (binding === null || binding === undefined) {
    return undefined;
  }
  const columnsById = _indexScopedColumns({ binding, columns });
  const outputs = _getOutputColumns({ binding, columnsById });
  if (outputs === undefined) {
    return undefined;
  }
  const addressColumnOriginalNames = _getAddressOriginalNames({
    addressColumnIds: binding.addressColumnIds,
    outputIds: outputs.outputIds,
    columnsById,
  });
  if (addressColumnOriginalNames === undefined) {
    return undefined;
  }
  return {
    addressColumnOriginalNames,
    outputColumnNames: outputs.outputColumnNames,
  };
}
