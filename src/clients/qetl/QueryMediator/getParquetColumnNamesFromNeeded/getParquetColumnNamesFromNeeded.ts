import {
  coversColumns,
  normalizeColumns,
} from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { getStoredDatasetColumns } from "@/lib/datasetLocations/getStoredDatasetColumns/getStoredDatasetColumns";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { DatasetLocationColumns } from "@/clients/qetl/QueryMediator/datasetLocations/getDatasetLocationColumns/getDatasetLocationColumns";
import type { DatasetLocationState } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";

/** The names a dataset column uses in DuckDB (`name`) and in Parquet. */
export type DatasetColumnNames = Readonly<{
  id?: string;
  name: string;
  originalName: string;
  dictionaryBindingId?: string;
}>;

type LocationBindingOutputIds = Readonly<
  Pick<
    DatasetGeocodingBinding.T,
    "latitudeColumnId" | "longitudeColumnId" | "matchColumnId"
  >
>;

/** Options for mapping query-facing names to physical Parquet headers. */
export type GetParquetColumnNamesFromNeededOptions = Readonly<{
  datasetColumns: readonly DatasetColumnNames[];
  needed: readonly string[] | "all";
  locationColumns?: DatasetLocationColumns;
  locationBinding?: LocationBindingOutputIds | null;
  locationState?: DatasetLocationState;
}>;

function _getOutputNameSet(
  locationColumns: DatasetLocationColumns | undefined,
): ReadonlySet<string> {
  if (locationColumns === undefined) {
    return new Set();
  }
  const { outputColumnNames } = locationColumns;
  return new Set([
    outputColumnNames.latitude,
    outputColumnNames.longitude,
    outputColumnNames.locationMatch,
  ]);
}

function _getOrdinaryColumns(
  options: Readonly<{
    datasetColumns: readonly DatasetColumnNames[];
    locationBinding?: LocationBindingOutputIds | null;
    outputNames: ReadonlySet<string>;
  }>,
): readonly DatasetColumnNames[] {
  const { datasetColumns, locationBinding, outputNames } = options;
  const withoutBoundById =
    locationBinding === undefined || locationBinding === null
      ? datasetColumns
      : getStoredDatasetColumns({
          columns: datasetColumns.map((column) => {
            return { id: column.id ?? "", column };
          }),
          binding: locationBinding,
        }).map((entry) => {
          return entry.column;
        });
  if (outputNames.size === 0) {
    return withoutBoundById;
  }
  return withoutBoundById.filter((column) => {
    return !outputNames.has(column.name);
  });
}

function _isBrokenOutputRequested(
  options: Readonly<{
    datasetColumns: readonly DatasetColumnNames[];
    needed: readonly string[];
    locationBinding?: LocationBindingOutputIds | null;
    locationState?: DatasetLocationState;
  }>,
): boolean {
  const { datasetColumns, needed, locationBinding, locationState } = options;
  if (locationBinding === undefined || locationBinding === null) {
    return locationState === "broken";
  }
  const outputIds = new Set<string>([
    locationBinding.latitudeColumnId,
    locationBinding.longitudeColumnId,
    locationBinding.matchColumnId,
  ]);
  const boundOutputs = datasetColumns.filter((column) => {
    return column.id !== undefined && outputIds.has(column.id);
  });
  const nonOutputs = datasetColumns.filter((column) => {
    return column.id === undefined || !outputIds.has(column.id);
  });
  const hasMissingOutputColumn = boundOutputs.length < outputIds.size;
  return needed.some((neededName) => {
    const matchesBoundOutput = boundOutputs.some((column) => {
      return column.name === neededName || column.originalName === neededName;
    });
    if (matchesBoundOutput) {
      return true;
    }
    if (!hasMissingOutputColumn) {
      return false;
    }
    return !nonOutputs.some((column) => {
      return column.name === neededName || column.originalName === neededName;
    });
  });
}

function _getOriginalNameFromNeededName(
  options: Readonly<{
    neededName: string;
    ordinaryColumns: readonly DatasetColumnNames[];
  }>,
): string {
  const { neededName, ordinaryColumns } = options;
  const byName = ordinaryColumns.find((column) => {
    return column.name === neededName;
  });
  if (byName !== undefined) {
    return byName.originalName;
  }
  const byOriginalName = ordinaryColumns.find((column) => {
    return column.originalName === neededName;
  });
  return byOriginalName?.originalName ?? neededName;
}

function _expandNeededToParquetNames(
  options: Readonly<{
    needed: readonly string[];
    ordinaryColumns: readonly DatasetColumnNames[];
    locationColumns?: DatasetLocationColumns;
    outputNames: ReadonlySet<string>;
  }>,
): readonly string[] | "all" {
  const { needed, ordinaryColumns, locationColumns, outputNames } = options;
  return normalizeColumns(
    needed.flatMap((neededName) => {
      if (locationColumns !== undefined && outputNames.has(neededName)) {
        return locationColumns.addressColumnOriginalNames;
      }
      return [_getOriginalNameFromNeededName({ neededName, ordinaryColumns })];
    }),
  );
}

function _coversAllPhysicalHeaders(
  options: Readonly<{
    parquetNames: readonly string[];
    ordinaryColumns: readonly DatasetColumnNames[];
  }>,
): boolean {
  const physicalOriginalNames = options.ordinaryColumns
    .filter((column) => {
      return column.dictionaryBindingId === undefined;
    })
    .map((column) => {
      return column.originalName;
    });
  return (
    physicalOriginalNames.length > 0 &&
    coversColumns(options.parquetNames, physicalOriginalNames)
  );
}

/**
 * The physical Parquet headers that cover a needed set of query-facing names.
 *
 * View aliases (`DatasetColumn.name`) become `originalName`, and requested
 * bound location output columns expand to their ordered stored address input
 * headers without reinterpreting stored names as aliases. A finite set that
 * already covers every physical header (excluding bound location outputs and
 * dictionary copies) is `"all"`. Broken bindings with a requested output and
 * unread location settings force `"all"`.
 */
export function getParquetColumnNamesFromNeeded(
  options: GetParquetColumnNamesFromNeededOptions,
): readonly string[] | "all" {
  if (
    options.needed === "all" ||
    options.locationState === "unread-settings"
  ) {
    return "all";
  }
  if (
    options.locationColumns === undefined &&
    _isBrokenOutputRequested({
      datasetColumns: options.datasetColumns,
      needed: options.needed,
      locationBinding: options.locationBinding,
      locationState: options.locationState,
    })
  ) {
    return "all";
  }
  const outputNames = _getOutputNameSet(options.locationColumns);
  const ordinaryColumns = _getOrdinaryColumns({
    datasetColumns: options.datasetColumns,
    locationBinding: options.locationBinding,
    outputNames,
  });
  const parquetNames = _expandNeededToParquetNames({
    needed: options.needed,
    ordinaryColumns,
    locationColumns: options.locationColumns,
    outputNames,
  });
  if (
    parquetNames === "all" ||
    _coversAllPhysicalHeaders({ parquetNames, ordinaryColumns })
  ) {
    return "all";
  }
  return parquetNames;
}
