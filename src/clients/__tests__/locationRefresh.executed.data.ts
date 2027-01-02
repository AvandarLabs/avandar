/**
 * Dataset IDs, rows, found locations and catalog records of the executed
 * location refresh suite.
 */
import {
  FOUND_LOCATION_ID,
  LOCATED_DATASET_ID,
  LOCATED_WORKSPACE_ID,
  makeFoundLocationForTest,
  makeLocatedColumnForTest,
  makeLocatedColumnsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";

const ROW_ID_COLUMN_ID =
  "33333333-3333-4333-8333-333333333309" as DatasetColumn.Id;
const REMOVED_FOUND_ID =
  "55555555-5555-4555-8555-555555555502" as GeocodedAddress.Id;

/** Virtual dataset UUID evaluated over the located base dataset. */
export const VIRTUAL_DATASET_ID =
  "22222222-2222-4222-8222-222222222277" as Dataset.Id;
/** Live-source TTL used by virtual materialization tests. */
export const BASE_TTL_MS = 60_000;
/** Physical row tuple matching `KNOWN_FOUND_LOCATION`. */
export const KNOWN_ROW_SQL = `(1, '123 Main St', 'Bogota')`;
/** Physical row tuple matching `REMOVED_FOUND_LOCATION`. */
export const REMOVED_ROW_SQL = `(2, '456 Oak Ave', 'Lima')`;
/** Physical row tuple absent from the stored found-location lookup. */
export const NEW_ROW_SQL = `(3, '789 Fresh Rd', 'Quito')`;
/** Stored provider found location for `KNOWN_ROW_SQL`. */
export const KNOWN_FOUND_LOCATION = makeFoundLocationForTest({
  id: FOUND_LOCATION_ID,
  addressKey: "123 main st, bogota",
  addressText: "123 Main St, Bogota",
  latitude: 4.6097,
  longitude: -74.0817,
  precision: "address",
  source: "provider",
});
/** Stored manual found location for `REMOVED_ROW_SQL`. */
export const REMOVED_FOUND_LOCATION = makeFoundLocationForTest({
  id: REMOVED_FOUND_ID,
  addressKey: "456 oak ave, lima",
  addressText: "456 Oak Ave, Lima",
  latitude: -12.0464,
  longitude: -77.0428,
  precision: undefined,
  matchedLevel: undefined,
  confidence: undefined,
  source: "manual",
});

/** Saved query over the located dataset. */
export const VIRTUAL_SQL = [
  'SELECT "row_id", "street", "latitude", "longitude", "location_match"',
  `FROM "${LOCATED_DATASET_ID}" ORDER BY "row_id"`,
].join(" ");

/** Builds a `VALUES` query producing `(row_id, street, city)` rows. */
export function makeLocationRowsSqlFromRowTuples(
  rowTuples: readonly string[],
): string {
  return `SELECT * FROM (VALUES ${rowTuples.join(", ")}) AS t(row_id, street, city)`;
}

/** Catalog records of the base and virtual datasets. */
export const EXECUTED_DATASETS_BY_ID: Record<
  string,
  Record<string, unknown>
> = {
  [LOCATED_DATASET_ID]: {
    id: LOCATED_DATASET_ID,
    name: "addresses",
    sourceType: "csv_file",
    workspaceId: LOCATED_WORKSPACE_ID,
  },
  [VIRTUAL_DATASET_ID]: {
    id: VIRTUAL_DATASET_ID,
    name: "located-view",
    sourceType: "virtual",
    workspaceId: LOCATED_WORKSPACE_ID,
  },
};

/** Catalog columns of the located dataset. */
export const EXECUTED_COLUMNS = [
  makeLocatedColumnForTest({
    id: ROW_ID_COLUMN_ID,
    originalName: "row_id",
    name: "row_id",
    originalDataType: "INTEGER",
    detectedDataType: "INTEGER",
    dataType: "bigint",
    columnIdx: 0,
  }),
  ...makeLocatedColumnsForTest().map((column, index) => {
    return { ...column, columnIdx: index + 1 };
  }),
];
