/**
 * Unit tests for `getStoredDatasetColumns`, verifying ID-based filtering of
 * bound location output columns across renames, suffixes, and broken bindings.
 */

import { prop } from "@avandar/utils";
import { describe, expect, it } from "vitest";
import { getStoredDatasetColumns } from "@/lib/datasetLocations/getStoredDatasetColumns/getStoredDatasetColumns";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";

const ID_COL = "11111111-1111-4111-8111-111111111111" as DatasetColumn.Id;
const STREET_COL = "22222222-2222-4222-8222-222222222222" as DatasetColumn.Id;
const CITY_COL = "33333333-3333-4333-8333-333333333333" as DatasetColumn.Id;
const REAL_LAT_COL = "44444444-4444-4444-8444-444444444444" as DatasetColumn.Id;
const BOUND_LAT_COL =
  "55555555-5555-4555-8555-555555555555" as DatasetColumn.Id;
const BOUND_LNG_COL =
  "66666666-6666-4666-8666-666666666666" as DatasetColumn.Id;
const BOUND_MATCH_COL =
  "77777777-7777-4777-8777-777777777777" as DatasetColumn.Id;
const KEEP_ORIG_COL =
  "88888888-8888-4888-8888-888888888888" as DatasetColumn.Id;
const MISSING_ADDR_COL =
  "99999999-9999-4999-8999-999999999999" as DatasetColumn.Id;

type MinimalColumn = Readonly<{
  id: DatasetColumn.Id;
  name: string;
  originalName: string;
  dictionaryBindingId?: string;
}>;

const SAMPLE_COLUMNS: readonly MinimalColumn[] = [
  { id: ID_COL, name: "id", originalName: "id" },
  { id: STREET_COL, name: "street_addr", originalName: "street" },
  { id: CITY_COL, name: "city", originalName: "city" },
  { id: REAL_LAT_COL, name: "latitude", originalName: "latitude" },
  {
    id: BOUND_LAT_COL,
    name: "location_latitude_2",
    originalName: "location_latitude_2",
  },
  {
    id: BOUND_LNG_COL,
    name: "renamed_lng",
    originalName: "location_longitude_2",
  },
  {
    id: BOUND_MATCH_COL,
    name: "match_quality",
    originalName: "location_match",
  },
];

describe("getStoredDatasetColumns", () => {
  it("removes bound outputs by ID even when renamed, suffixed, or input is missing", () => {
    const binding = {
      addressColumnIds: [STREET_COL, MISSING_ADDR_COL],
      latitudeColumnId: BOUND_LAT_COL,
      longitudeColumnId: BOUND_LNG_COL,
      matchColumnId: BOUND_MATCH_COL,
    } satisfies Pick<
      DatasetGeocodingBinding.T,
      | "addressColumnIds"
      | "latitudeColumnId"
      | "longitudeColumnId"
      | "matchColumnId"
    >;

    const stored = getStoredDatasetColumns({
      columns: SAMPLE_COLUMNS,
      binding,
    });

    expect(stored.map(prop("id"))).toEqual([
      ID_COL,
      STREET_COL,
      CITY_COL,
      REAL_LAT_COL,
    ]);
  });

  it("preserves original order and keep-original records for conversion processing", () => {
    const columnsWithKeepOriginal: readonly MinimalColumn[] = [
      { id: CITY_COL, name: "city", originalName: "city" },
      { id: BOUND_LAT_COL, name: "latitude", originalName: "latitude" },
      {
        id: KEEP_ORIG_COL,
        name: "city_original",
        originalName: "city",
        dictionaryBindingId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      },
      { id: BOUND_LNG_COL, name: "longitude", originalName: "longitude" },
      { id: ID_COL, name: "id", originalName: "id" },
      {
        id: BOUND_MATCH_COL,
        name: "location_match",
        originalName: "location_match",
      },
    ];

    const stored = getStoredDatasetColumns({
      columns: columnsWithKeepOriginal,
      binding: {
        latitudeColumnId: BOUND_LAT_COL,
        longitudeColumnId: BOUND_LNG_COL,
        matchColumnId: BOUND_MATCH_COL,
      },
    });

    expect(stored).toEqual([
      columnsWithKeepOriginal[0],
      columnsWithKeepOriginal[2],
      columnsWithKeepOriginal[4],
    ]);
  });

  it("returns an unchanged shallow copy when no binding is provided", () => {
    const withUndefined = getStoredDatasetColumns({
      columns: SAMPLE_COLUMNS,
      binding: undefined,
    });
    const withNull = getStoredDatasetColumns({
      columns: SAMPLE_COLUMNS,
      binding: null,
    });

    expect(withUndefined).toEqual(SAMPLE_COLUMNS);
    expect(withUndefined).not.toBe(SAMPLE_COLUMNS);
    expect(withNull).toEqual(SAMPLE_COLUMNS);
    expect(withNull).not.toBe(SAMPLE_COLUMNS);
  });
});
