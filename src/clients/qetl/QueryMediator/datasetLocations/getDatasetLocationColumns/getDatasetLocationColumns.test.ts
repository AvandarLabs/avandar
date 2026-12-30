/**
 * Unit tests for `getDatasetLocationColumns`, covering ID-only resolution,
 * dataset/workspace scoping, renames, retyping, reordering, and broken
 * bindings.
 */

import { describe, expect, it } from "vitest";
import { getDatasetLocationColumns } from "@/clients/qetl/QueryMediator/datasetLocations/getDatasetLocationColumns/getDatasetLocationColumns";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

const WORKSPACE_A = "10000000-0000-4000-8000-000000000001" as Workspace.Id;
const WORKSPACE_B = "10000000-0000-4000-8000-000000000002" as Workspace.Id;
const DATASET_A = "20000000-0000-4000-8000-000000000001" as Dataset.Id;
const DATASET_B = "20000000-0000-4000-8000-000000000002" as Dataset.Id;
const USER_ID = "30000000-0000-4000-8000-000000000001" as User.Id;
const BINDING_ID =
  "40000000-0000-4000-8000-000000000001" as DatasetGeocodingBinding.Id;

const STREET_ID = "50000000-0000-4000-8000-000000000001" as DatasetColumn.Id;
const CITY_ID = "50000000-0000-4000-8000-000000000002" as DatasetColumn.Id;
const REAL_LAT_ID = "50000000-0000-4000-8000-000000000003" as DatasetColumn.Id;
const LAT_OUT_ID = "50000000-0000-4000-8000-000000000004" as DatasetColumn.Id;
const LNG_OUT_ID = "50000000-0000-4000-8000-000000000005" as DatasetColumn.Id;
const MATCH_OUT_ID = "50000000-0000-4000-8000-000000000006" as DatasetColumn.Id;
const MISSING_ID = "50000000-0000-4000-8000-000000000099" as DatasetColumn.Id;

type MakeColumnOverrides = Partial<
  Pick<
    DatasetColumn.T,
    "datasetId" | "workspaceId" | "dataType" | "detectedDataType" | "columnIdx"
  >
>;

function _makeColumn(
  options: Readonly<{
    id: DatasetColumn.Id;
    name: string;
    originalName: string;
    overrides?: MakeColumnOverrides;
  }>,
): DatasetColumn.T {
  return {
    __type: "DatasetColumn",
    id: options.id,
    name: options.name,
    originalName: options.originalName,
    datasetId: options.overrides?.datasetId ?? DATASET_A,
    workspaceId: options.overrides?.workspaceId ?? WORKSPACE_A,
    dataType: options.overrides?.dataType ?? "varchar",
    detectedDataType: options.overrides?.detectedDataType ?? "VARCHAR",
    originalDataType: "VARCHAR",
    description: undefined,
    columnIdx: options.overrides?.columnIdx ?? 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

function _makeBinding(
  overrides?: Partial<DatasetGeocodingBinding.T>,
): DatasetGeocodingBinding.T {
  return {
    __type: "DatasetGeocodingBinding",
    id: BINDING_ID,
    datasetId: DATASET_A,
    workspaceId: WORKSPACE_A,
    addressColumnIds: [STREET_ID, CITY_ID],
    countryCode: "co",
    language: "es",
    consentedAt: "2026-01-01T00:00:00.000Z",
    consentedBy: USER_ID,
    latitudeColumnId: LAT_OUT_ID,
    longitudeColumnId: LNG_OUT_ID,
    matchColumnId: MATCH_OUT_ID,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("getDatasetLocationColumns", () => {
  it("resolves original input names in binding order and current output names across renames and retyping", () => {
    const columns: readonly DatasetColumn.T[] = [
      _makeColumn({
        id: CITY_ID,
        name: "municipality_code",
        originalName: "city_raw",
        overrides: { dataType: "double", columnIdx: 0 },
      }),
      _makeColumn({
        id: REAL_LAT_ID,
        name: "latitude",
        originalName: "latitude",
        overrides: { dataType: "double", columnIdx: 1 },
      }),
      _makeColumn({
        id: STREET_ID,
        name: "street_renamed",
        originalName: "street_raw",
        overrides: { dataType: "varchar", columnIdx: 2 },
      }),
      _makeColumn({
        id: LAT_OUT_ID,
        name: "location_latitude_2",
        originalName: "location_latitude_2",
        overrides: { dataType: "double", columnIdx: 3 },
      }),
      _makeColumn({
        id: LNG_OUT_ID,
        name: "custom_longitude",
        originalName: "location_longitude_2",
        overrides: { dataType: "double", columnIdx: 4 },
      }),
      _makeColumn({
        id: MATCH_OUT_ID,
        name: "match_label",
        originalName: "location_match",
        overrides: { columnIdx: 5 },
      }),
    ];

    const resolved = getDatasetLocationColumns({
      binding: _makeBinding(),
      columns,
    });

    expect(resolved).toEqual({
      addressColumnOriginalNames: ["street_raw", "city_raw"],
      outputColumnNames: {
        latitude: "location_latitude_2",
        longitude: "custom_longitude",
        locationMatch: "match_label",
      },
    });
  });

  it("returns undefined when binding is absent", () => {
    const columns = [
      _makeColumn({ id: STREET_ID, name: "street", originalName: "street" }),
    ];

    expect(
      getDatasetLocationColumns({ binding: undefined, columns }),
    ).toBeUndefined();
    expect(
      getDatasetLocationColumns({ binding: null, columns }),
    ).toBeUndefined();
  });

  it("returns undefined when an output column is missing instead of guessing by name", () => {
    const columns: readonly DatasetColumn.T[] = [
      _makeColumn({ id: STREET_ID, name: "street", originalName: "street" }),
      _makeColumn({ id: CITY_ID, name: "city", originalName: "city" }),
      _makeColumn({
        id: REAL_LAT_ID,
        name: "latitude",
        originalName: "latitude",
      }),
      _makeColumn({
        id: LNG_OUT_ID,
        name: "longitude",
        originalName: "longitude",
      }),
      _makeColumn({
        id: MATCH_OUT_ID,
        name: "location_match",
        originalName: "location_match",
      }),
    ];

    expect(
      getDatasetLocationColumns({ binding: _makeBinding(), columns }),
    ).toBeUndefined();
  });

  it("returns undefined when an address input column is missing instead of shortening the binding", () => {
    const columns: readonly DatasetColumn.T[] = [
      _makeColumn({ id: STREET_ID, name: "street", originalName: "street" }),
      _makeColumn({
        id: LAT_OUT_ID,
        name: "latitude",
        originalName: "latitude",
      }),
      _makeColumn({
        id: LNG_OUT_ID,
        name: "longitude",
        originalName: "longitude",
      }),
      _makeColumn({
        id: MATCH_OUT_ID,
        name: "location_match",
        originalName: "location_match",
      }),
    ];

    expect(
      getDatasetLocationColumns({
        binding: _makeBinding({ addressColumnIds: [STREET_ID, MISSING_ID] }),
        columns,
      }),
    ).toBeUndefined();
  });

  it("returns undefined when any input or output column belongs to another dataset or workspace", () => {
    const otherDatasetColumns: readonly DatasetColumn.T[] = [
      _makeColumn({
        id: STREET_ID,
        name: "street",
        originalName: "street",
        overrides: { datasetId: DATASET_B },
      }),
      _makeColumn({ id: CITY_ID, name: "city", originalName: "city" }),
      _makeColumn({
        id: LAT_OUT_ID,
        name: "latitude",
        originalName: "latitude",
      }),
      _makeColumn({
        id: LNG_OUT_ID,
        name: "longitude",
        originalName: "longitude",
      }),
      _makeColumn({
        id: MATCH_OUT_ID,
        name: "location_match",
        originalName: "location_match",
      }),
    ];

    const otherWorkspaceColumns: readonly DatasetColumn.T[] = [
      _makeColumn({ id: STREET_ID, name: "street", originalName: "street" }),
      _makeColumn({ id: CITY_ID, name: "city", originalName: "city" }),
      _makeColumn({
        id: LAT_OUT_ID,
        name: "latitude",
        originalName: "latitude",
        overrides: { workspaceId: WORKSPACE_B },
      }),
      _makeColumn({
        id: LNG_OUT_ID,
        name: "longitude",
        originalName: "longitude",
      }),
      _makeColumn({
        id: MATCH_OUT_ID,
        name: "location_match",
        originalName: "location_match",
      }),
    ];

    expect(
      getDatasetLocationColumns({
        binding: _makeBinding(),
        columns: otherDatasetColumns,
      }),
    ).toBeUndefined();
    expect(
      getDatasetLocationColumns({
        binding: _makeBinding(),
        columns: otherWorkspaceColumns,
      }),
    ).toBeUndefined();
  });

  it("returns undefined for empty, duplicate, or overlapping address and output IDs", () => {
    const columns: readonly DatasetColumn.T[] = [
      _makeColumn({ id: STREET_ID, name: "street", originalName: "street" }),
      _makeColumn({ id: CITY_ID, name: "city", originalName: "city" }),
      _makeColumn({
        id: LAT_OUT_ID,
        name: "latitude",
        originalName: "latitude",
      }),
      _makeColumn({
        id: LNG_OUT_ID,
        name: "longitude",
        originalName: "longitude",
      }),
      _makeColumn({
        id: MATCH_OUT_ID,
        name: "location_match",
        originalName: "location_match",
      }),
    ];

    expect(
      getDatasetLocationColumns({
        binding: _makeBinding({ addressColumnIds: [] }),
        columns,
      }),
    ).toBeUndefined();
    expect(
      getDatasetLocationColumns({
        binding: _makeBinding({ addressColumnIds: [STREET_ID, STREET_ID] }),
        columns,
      }),
    ).toBeUndefined();
    expect(
      getDatasetLocationColumns({
        binding: _makeBinding({ addressColumnIds: [STREET_ID, LAT_OUT_ID] }),
        columns,
      }),
    ).toBeUndefined();
    expect(
      getDatasetLocationColumns({
        binding: _makeBinding({ longitudeColumnId: LAT_OUT_ID }),
        columns,
      }),
    ).toBeUndefined();
  });
});
