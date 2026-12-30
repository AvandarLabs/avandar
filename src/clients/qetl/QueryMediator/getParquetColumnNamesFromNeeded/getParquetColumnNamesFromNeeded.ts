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

function _foldAsciiLower(value: string): string {
  return value.replace(/[A-Z]/g, (ch) => {
    return ch.toLowerCase();
  });
}

function _getOutputNameSets(
  locationColumns: DatasetLocationColumns | undefined,
): Readonly<{
  exact: ReadonlySet<string>;
  folded: ReadonlySet<string>;
}> {
  if (locationColumns === undefined) {
    return { exact: new Set(), folded: new Set() };
  }
  const names = [
    locationColumns.outputColumnNames.latitude,
    locationColumns.outputColumnNames.longitude,
    locationColumns.outputColumnNames.locationMatch,
  ];
  return {
    exact: new Set(names),
    folded: new Set(names.map(_foldAsciiLower)),
  };
}

function _getOrdinaryColumns(
  options: Readonly<{
    datasetColumns: readonly DatasetColumnNames[];
    locationBinding?: LocationBindingOutputIds | null;
    outputNames: ReadonlySet<string>;
  }>,
): readonly DatasetColumnNames[] {
  const { datasetColumns, locationBinding, outputNames } = options;
  if (locationBinding !== undefined && locationBinding !== null) {
    return getStoredDatasetColumns({
      columns: datasetColumns.map((column) => {
        return { id: column.id ?? "", column };
      }),
      binding: locationBinding,
    }).map((entry) => {
      return entry.column;
    });
  }
  if (outputNames.size === 0) {
    return datasetColumns;
  }
  return datasetColumns.filter((column) => {
    return !outputNames.has(column.name);
  });
}

function _columnMatchesFoldedName(
  options: Readonly<{ column: DatasetColumnNames; foldedNeeded: string }>,
): boolean {
  const { column, foldedNeeded } = options;
  return (
    _foldAsciiLower(column.name) === foldedNeeded ||
    _foldAsciiLower(column.originalName) === foldedNeeded
  );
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
    const foldedNeeded = _foldAsciiLower(neededName);
    const matchesBoundOutput = boundOutputs.some((column) => {
      return _columnMatchesFoldedName({ column, foldedNeeded });
    });
    if (matchesBoundOutput) {
      return true;
    }
    if (!hasMissingOutputColumn) {
      return false;
    }
    return !nonOutputs.some((column) => {
      return _columnMatchesFoldedName({ column, foldedNeeded });
    });
  });
}

function _getDistinctOriginalNames(
  columns: readonly DatasetColumnNames[],
): readonly string[] {
  return [
    ...new Set(
      columns.map((column) => {
        return column.originalName;
      }),
    ),
  ];
}

function _getOrdinaryMatchForNeededName(
  options: Readonly<{
    neededName: string;
    ordinaryColumns: readonly DatasetColumnNames[];
  }>,
):
  | { kind: "none" }
  | { kind: "ambiguous" }
  | { kind: "unique"; originalName: string } {
  const { neededName, ordinaryColumns } = options;
  const foldedNeeded = _foldAsciiLower(neededName);
  const byName = ordinaryColumns.filter((column) => {
    return _foldAsciiLower(column.name) === foldedNeeded;
  });
  if (byName.length > 0) {
    if (_getDistinctOriginalNames(byName).length > 1) {
      return { kind: "ambiguous" };
    }
    const exact = byName.find((column) => {
      return column.name === neededName;
    });
    return {
      kind: "unique",
      originalName: (exact ?? byName[0]!).originalName,
    };
  }
  const byOriginal = ordinaryColumns.filter((column) => {
    return _foldAsciiLower(column.originalName) === foldedNeeded;
  });
  if (byOriginal.length === 0) {
    return { kind: "none" };
  }
  if (_getDistinctOriginalNames(byOriginal).length > 1) {
    return { kind: "ambiguous" };
  }
  const exact = byOriginal.find((column) => {
    return column.originalName === neededName;
  });
  return {
    kind: "unique",
    originalName: (exact ?? byOriginal[0]!).originalName,
  };
}

function _expandNeededToParquetNames(
  options: Readonly<{
    needed: readonly string[];
    ordinaryColumns: readonly DatasetColumnNames[];
    locationColumns?: DatasetLocationColumns;
    foldedOutputNames: ReadonlySet<string>;
  }>,
): readonly string[] | "all" {
  const { needed, ordinaryColumns, locationColumns, foldedOutputNames } =
    options;
  const expanded = needed.map((neededName): readonly string[] | "all" => {
    const matchesOutput =
      locationColumns !== undefined &&
      foldedOutputNames.has(_foldAsciiLower(neededName));
    const ordinaryMatch = _getOrdinaryMatchForNeededName({
      neededName,
      ordinaryColumns,
    });
    if (ordinaryMatch.kind === "ambiguous") {
      return "all";
    }
    if (matchesOutput && ordinaryMatch.kind === "unique") {
      return "all";
    }
    if (matchesOutput && locationColumns !== undefined) {
      return locationColumns.addressColumnOriginalNames;
    }
    return ordinaryMatch.kind === "unique"
      ? [ordinaryMatch.originalName]
      : [neededName];
  });
  if (expanded.includes("all")) {
    return "all";
  }
  return normalizeColumns(
    expanded.flatMap((entry) => {
      return entry === "all" ? [] : entry;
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
 * dictionary copies) is `"all"`. Broken bindings with a requested output,
 * ASCII case-folded ambiguity, and unread location settings force `"all"`.
 */
export function getParquetColumnNamesFromNeeded(
  options: GetParquetColumnNamesFromNeededOptions,
): readonly string[] | "all" {
  if (options.needed === "all" || options.locationState === "unread-settings") {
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
  const outputNameSets = _getOutputNameSets(options.locationColumns);
  const ordinaryColumns = _getOrdinaryColumns({
    datasetColumns: options.datasetColumns,
    locationBinding: options.locationBinding,
    outputNames: outputNameSets.exact,
  });
  const parquetNames = _expandNeededToParquetNames({
    needed: options.needed,
    ordinaryColumns,
    locationColumns: options.locationColumns,
    foldedOutputNames: outputNameSets.folded,
  });
  if (
    parquetNames === "all" ||
    _coversAllPhysicalHeaders({ parquetNames, ordinaryColumns })
  ) {
    return "all";
  }
  return parquetNames;
}
