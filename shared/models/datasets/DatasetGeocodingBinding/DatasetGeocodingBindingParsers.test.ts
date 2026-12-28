import { describe, expect, it } from "vitest";
import { z } from "zod";
import { DatasetGeocodingBindingParsers } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding.ts";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn.ts";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding.ts";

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

// Simulates an untyped SQLite or wire row before schema validation runs.
function _asDatabaseReadRow(
  rawValue: unknown,
): DatasetGeocodingBinding.T<"DBRead"> {
  return rawValue as DatasetGeocodingBinding.T<"DBRead">;
}

function _makeDesktopRow(
  addressColumnIdsJson: string,
): DatasetGeocodingBinding.T<"DBRead"> {
  return _asDatabaseReadRow({
    ...DB_ROW,
    address_column_ids: addressColumnIdsJson,
  });
}

function _captureThrownError(action: () => unknown): unknown {
  try {
    action();
    return undefined;
  } catch (error) {
    return error;
  }
}

describe("DatasetGeocodingBindingParsers", () => {
  it("keeps the address columns in their stored order, most specific first", () => {
    const model = DatasetGeocodingBindingParsers.fromDBReadToModelRead(DB_ROW);
    expect(model.addressColumnIds).toEqual([
      "c2500002-0000-4000-8000-000000000002",
      "c2500001-0000-4000-8000-000000000001",
    ]);
  });

  it("keeps the stored address-column order when desktop SQLite stores address_column_ids as JSON", () => {
    const desktopRow = _makeDesktopRow(
      JSON.stringify(DB_ROW.address_column_ids),
    );
    const model =
      DatasetGeocodingBindingParsers.fromDBReadToModelRead(desktopRow);
    const expectedModel =
      DatasetGeocodingBindingParsers.fromDBReadToModelRead(DB_ROW);

    expect(model.addressColumnIds satisfies DatasetColumn.Id[]).toEqual([
      "c2500002-0000-4000-8000-000000000002",
      "c2500001-0000-4000-8000-000000000001",
    ]);
    expect(model).toEqual(expectedModel);
  });

  it("rejects a malformed JSON address_column_ids string with a ZodError", () => {
    const error = _captureThrownError(() => {
      return DatasetGeocodingBindingParsers.fromDBReadToModelRead(
        _makeDesktopRow("not-json"),
      );
    });

    expect(error).toBeInstanceOf(z.ZodError);
    expect((error as z.ZodError).issues).toEqual([
      expect.objectContaining({
        code: "invalid_type",
        path: ["address_column_ids"],
      }),
    ]);
    expect((error as z.ZodError).message).toContain(
      "[DatasetGeocodingBinding:DBReadSchema]",
    );
  });

  it("rejects a non-array JSON address_column_ids string with a ZodError", () => {
    const error = _captureThrownError(() => {
      return DatasetGeocodingBindingParsers.fromDBReadToModelRead(
        _makeDesktopRow('{"a":1}'),
      );
    });

    expect(error).toBeInstanceOf(z.ZodError);
    expect((error as z.ZodError).issues).toEqual([
      expect.objectContaining({
        code: "invalid_type",
        path: ["address_column_ids"],
      }),
    ]);
    expect((error as z.ZodError).message).toContain(
      "[DatasetGeocodingBinding:DBReadSchema]",
    );
  });

  it("rejects a JSON-encoded address_column_ids array containing a non-UUID with a ZodError", () => {
    const error = _captureThrownError(() => {
      return DatasetGeocodingBindingParsers.fromDBReadToModelRead(
        _makeDesktopRow('["not-a-uuid"]'),
      );
    });

    expect(error).toBeInstanceOf(z.ZodError);
    expect((error as z.ZodError).issues).toEqual([
      expect.objectContaining({
        path: ["address_column_ids", 0],
      }),
    ]);
    expect((error as z.ZodError).message).toContain(
      "[DatasetGeocodingBinding:DBReadSchema]",
    );
  });

  it.each([
    { label: "null", value: null },
    { label: "undefined", value: undefined },
    { label: "an array", value: [] },
    { label: "a primitive string", value: "not-a-row" },
  ])(
    "rejects $label input with a ZodError instead of a TypeError",
    ({ value }) => {
      const error = _captureThrownError(() => {
        return DatasetGeocodingBindingParsers.fromDBReadToModelRead(
          _asDatabaseReadRow(value),
        );
      });

      expect(error).toBeInstanceOf(z.ZodError);
      expect((error as z.ZodError).message).toContain(
        "[DatasetGeocodingBinding:DBReadSchema]",
      );
    },
  );

  it("returns the three location column ids", () => {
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
