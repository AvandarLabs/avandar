import { describe, expect, it } from "vitest";
import { DatasetGeocodingBindingParsers } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding.ts";

const DB_ROW = {
  address_column_ids: [
    "c2500002-0000-4000-8000-000000000002",
    "c2500001-0000-4000-8000-000000000001",
  ],
  consented_at: "2026-12-20T10:00:00+00:00",
  consented_by: "c2000001-0000-4000-8000-000000000001",
  country_code: "gb",
  created_at: "2026-12-20T10:00:00+00:00",
  dataset_id: "c2400001-0000-4000-8000-000000000001",
  id: "c2600001-0000-4000-8000-000000000001",
  language: "en",
  latitude_column_id: "c2500003-0000-4000-8000-000000000003",
  longitude_column_id: "c2500004-0000-4000-8000-000000000004",
  match_column_id: "c2500005-0000-4000-8000-000000000005",
  updated_at: "2026-12-20T10:00:00+00:00",
  workspace_id: "c2100001-0000-4000-8000-000000000001",
};

describe("DatasetGeocodingBindingParsers", () => {
  it("keeps the address columns in their stored order, most specific first", () => {
    const model = DatasetGeocodingBindingParsers.fromDBReadToModelRead(DB_ROW);
    expect(model.addressColumnIds).toEqual([
      "c2500002-0000-4000-8000-000000000002",
      "c2500001-0000-4000-8000-000000000001",
    ]);
  });

  it("reads the three location column ids", () => {
    const model = DatasetGeocodingBindingParsers.fromDBReadToModelRead(DB_ROW);
    expect([
      model.latitudeColumnId,
      model.longitudeColumnId,
      model.matchColumnId,
    ]).toEqual([
      "c2500003-0000-4000-8000-000000000003",
      "c2500004-0000-4000-8000-000000000004",
      "c2500005-0000-4000-8000-000000000005",
    ]);
  });

  it("writes the address columns back in the same order", () => {
    const model = DatasetGeocodingBindingParsers.fromDBReadToModelRead(DB_ROW);
    const databaseRow =
      DatasetGeocodingBindingParsers.fromModelInsertToDBInsert(model);
    expect(databaseRow.address_column_ids).toEqual(DB_ROW.address_column_ids);
  });
});
