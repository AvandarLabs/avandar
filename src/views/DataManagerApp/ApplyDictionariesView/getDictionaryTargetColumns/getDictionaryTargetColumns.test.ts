/**
 * Unit tests for `getDictionaryTargetColumns`, pinning stored-column ID
 * filtering, keep-original removal, `columnIdx` ordering, and pending vs.
 * confirmed-absent location settings.
 */

import { Model } from "@avandar/models";
import { describe, expect, it } from "vitest";
import { getDictionaryTargetColumns } from "@/views/DataManagerApp/ApplyDictionariesView/getDictionaryTargetColumns/getDictionaryTargetColumns";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

const DATASET_ID = "11111111-1111-4111-8111-111111111111" as Dataset.Id;
const WORKSPACE_ID = "22222222-2222-4222-8222-222222222222" as Workspace.Id;
const USER_ID = "33333333-3333-4333-8333-333333333333" as User.Id;
const DICT_BINDING_ID =
  "44444444-4444-4444-8444-444444444444" as DictionaryBinding.Id;
const LOCATION_ID =
  "55555555-5555-4555-8555-555555555555" as DatasetGeocodingBinding.Id;

const STREET_ID = "66666666-6666-4666-8666-666666666601" as DatasetColumn.Id;
const REAL_LATITUDE_ID =
  "66666666-6666-4666-8666-666666666602" as DatasetColumn.Id;
const KEPT_COPY_ID = "66666666-6666-4666-8666-666666666603" as DatasetColumn.Id;
const BOUND_LAT_ID = "66666666-6666-4666-8666-666666666604" as DatasetColumn.Id;
const BOUND_LNG_ID = "66666666-6666-4666-8666-666666666605" as DatasetColumn.Id;
const BOUND_MATCH_ID =
  "66666666-6666-4666-8666-666666666606" as DatasetColumn.Id;

type MakeColumnOptions = Readonly<{
  id: DatasetColumn.Id;
  name: string;
  originalName?: string;
  columnIdx: number;
  dictionaryBindingId?: DictionaryBinding.Id;
}>;

function _makeColumn(options: MakeColumnOptions): DatasetColumn.T {
  return Model.make("DatasetColumn", {
    id: options.id,
    datasetId: DATASET_ID,
    workspaceId: WORKSPACE_ID,
    createdAt: "2026-12-20T00:00:00.000Z",
    updatedAt: "2026-12-20T00:00:00.000Z",
    name: options.name,
    originalName: options.originalName ?? options.name,
    originalDataType: "VARCHAR",
    detectedDataType: "VARCHAR",
    dataType: "varchar",
    description: undefined,
    columnIdx: options.columnIdx,
    dictionaryBindingId: options.dictionaryBindingId,
  });
}

function _makeLocationSettings(): DatasetGeocodingBinding.T {
  return Model.make("DatasetGeocodingBinding", {
    id: LOCATION_ID,
    datasetId: DATASET_ID,
    workspaceId: WORKSPACE_ID,
    addressColumnIds: [STREET_ID],
    latitudeColumnId: BOUND_LAT_ID,
    longitudeColumnId: BOUND_LNG_ID,
    matchColumnId: BOUND_MATCH_ID,
    countryCode: "us",
    language: "en",
    consentedAt: "2026-12-20T00:00:00.000Z",
    consentedBy: USER_ID,
    createdAt: "2026-12-20T00:00:00.000Z",
    updatedAt: "2026-12-20T00:00:00.000Z",
  });
}

const UNSORTED_COLUMNS: readonly DatasetColumn.T[] = [
  _makeColumn({
    id: BOUND_MATCH_ID,
    name: "match_quality",
    originalName: "location_match",
    columnIdx: 5,
  }),
  _makeColumn({
    id: REAL_LATITUDE_ID,
    name: "latitude",
    originalName: "latitude",
    columnIdx: 3,
  }),
  _makeColumn({
    id: BOUND_LAT_ID,
    name: "location_latitude_2",
    originalName: "location_latitude_2",
    columnIdx: 2,
  }),
  _makeColumn({
    id: KEPT_COPY_ID,
    name: "street_original",
    originalName: "street",
    columnIdx: 4,
    dictionaryBindingId: DICT_BINDING_ID,
  }),
  _makeColumn({
    id: STREET_ID,
    name: "street",
    originalName: "street",
    columnIdx: 1,
  }),
  _makeColumn({
    id: BOUND_LNG_ID,
    name: "renamed_lng",
    originalName: "location_longitude_2",
    columnIdx: 0,
  }),
];

describe("getDictionaryTargetColumns", () => {
  it("filters bound outputs and kept copies and sorts a fresh array by columnIdx", () => {
    const input = [...UNSORTED_COLUMNS];
    const snapshotIds = input.map((column) => {
      return column.id;
    });

    const targets = getDictionaryTargetColumns({
      columns: input,
      locationSettings: _makeLocationSettings(),
    });

    expect(targets).toBeDefined();
    expect(
      targets?.map((column) => {
        return column.id;
      }),
    ).toEqual([STREET_ID, REAL_LATITUDE_ID]);
    expect(targets).not.toBe(input);
    expect(
      input.map((column) => {
        return column.id;
      }),
    ).toEqual(snapshotIds);
  });

  it("returns undefined while location settings or columns are pending", () => {
    expect(
      getDictionaryTargetColumns({
        columns: UNSORTED_COLUMNS,
        locationSettings: undefined,
      }),
    ).toBeUndefined();
    expect(
      getDictionaryTargetColumns({
        columns: undefined,
        locationSettings: null,
      }),
    ).toBeUndefined();
  });

  it("keeps all non-kept-copy columns in columnIdx order when settings are absent", () => {
    const targets = getDictionaryTargetColumns({
      columns: UNSORTED_COLUMNS,
      locationSettings: null,
    });

    expect(
      targets?.map((column) => {
        return column.id;
      }),
    ).toEqual([
      BOUND_LNG_ID,
      STREET_ID,
      BOUND_LAT_ID,
      REAL_LATITUDE_ID,
      BOUND_MATCH_ID,
    ]);
  });
});
