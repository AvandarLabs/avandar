/**
 * Executes the full stored-key chain in real DuckDB: collect distinct keys
 * with production `readDistinctAddresses` (`AddressChainSql`), serialize found
 * locations via `LocationLookup`, load joined and raw views through production
 * `loadParquetIntoDuckDb`, and cross-check public, row-numbered, and `ava_raw_`
 * views.
 */

import { quoteSqlLiteral } from "@avandar/utils/sql";
import { describe, expect, it } from "vitest";
import {
  ADDRESS_PROJECTION_REPLACEMENTS,
  buildCoreFoundLocationRows,
  CORE_ADDRESS_COLUMNS,
  CORE_STORED_SQL,
  EXPECTED_CORE_OUTCOMES,
  makeFoundLocationFixture,
  runLocationJoinKeysScenario,
} from "@/clients/__tests__/locationJoinKeys.executed.fixtures";
import {
  LOCATION_MATCH_NOT_FOUND,
  LOCATION_MATCH_PLACED_BY_HAND,
} from "@/clients/qetl/QueryMediator/datasetLocations/LocationLookup/LocationLookup";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { ExecutedRowRecord } from "@/clients/__tests__/locationJoinKeys.executed.fixtures";

const CORE_DATASET_ID = "20000000-0000-4000-8000-000000000011" as Dataset.Id;
const PROJECTED_DATASET_ID =
  "20000000-0000-4000-8000-000000000012" as Dataset.Id;
const LONG_DATASET_ID = "20000000-0000-4000-8000-000000000013" as Dataset.Id;

function _projectOutcomes(
  rows: ReadonlyArray<Readonly<ExecutedRowRecord>>,
): Array<readonly unknown[]> {
  return rows.map((row) => {
    return [row.row_id, row.latitude, row.longitude, row.location_match];
  });
}

function _pickRowPairs(
  options: Readonly<{
    numberedRows: ReadonlyArray<Readonly<ExecutedRowRecord>>;
    locationMatch: string;
  }>,
): Array<readonly [unknown, number]> {
  return options.numberedRows
    .filter((row) => {
      return row.location_match === options.locationMatch;
    })
    .map((row) => {
      return [row.row_id, Number(row.file_row_number)] as const;
    });
}

function _schemaColumnNames(
  schema: ReadonlyArray<Readonly<ExecutedRowRecord>>,
): string[] {
  return schema.map((column) => {
    return String(column.column_name);
  });
}

function _expectLocationSchemaBoundary(
  options: Readonly<{
    publicSchema: ReadonlyArray<Readonly<ExecutedRowRecord>>;
    numberedSchema: ReadonlyArray<Readonly<ExecutedRowRecord>>;
    rawSchema: ReadonlyArray<Readonly<ExecutedRowRecord>>;
  }>,
): string[] {
  const publicNames = _schemaColumnNames(options.publicSchema);
  const numberedNames = _schemaColumnNames(options.numberedSchema);
  const rawNames = _schemaColumnNames(options.rawSchema);
  ["latitude", "longitude", "location_match"].forEach((columnName) => {
    expect(publicNames).toContain(columnName);
    expect(numberedNames).toContain(columnName);
    expect(rawNames).not.toContain(columnName);
  });
  expect(publicNames).not.toContain("__ava_address_key");
  expect(numberedNames).not.toContain("__ava_address_key");
  return rawNames;
}

describe("locationJoinKeys collection and join cross-check, executed", () => {
  it("matches every collected key to its exact counted physical row IDs across production joined views and leaves ava_raw_ unjoined", async () => {
    const result = await runLocationJoinKeysScenario({
      datasetId: CORE_DATASET_ID,
      storedSql: CORE_STORED_SQL,
      addressColumns: CORE_ADDRESS_COLUMNS,
      buildFoundRows: buildCoreFoundLocationRows,
    });
    const countByKey = new Map(
      result.collected.addresses.map((row) => {
        return [row.addressKey, row.rowCount] as const;
      }),
    );

    expect(result.collected.rowCount).toBe(6);
    expect(countByKey.get("12, main st, york")).toBe(2);
    expect(countByKey.get("york")).toBe(1);
    expect(countByKey.get("789, ghost rd, quito")).toBe(1);
    expect(countByKey.get("999, unseen ln, cusco")).toBe(1);
    expect(
      result.collected.addresses.find((row) => {
        return row.addressKey === "york";
      })?.parts,
    ).toEqual(["", "", "York"]);
    expect(_projectOutcomes(result.publicRows)).toEqual(EXPECTED_CORE_OUTCOMES);
    expect(_projectOutcomes(result.numberedRows)).toEqual(
      EXPECTED_CORE_OUTCOMES,
    );

    const providerPairs = _pickRowPairs({
      numberedRows: result.numberedRows,
      locationMatch: "address",
    });
    expect(providerPairs).toHaveLength(countByKey.get("12, main st, york")!);
    expect(providerPairs).toEqual([
      [1, 0],
      [2, 1],
    ]);
    const manualPairs = _pickRowPairs({
      numberedRows: result.numberedRows,
      locationMatch: LOCATION_MATCH_PLACED_BY_HAND,
    });
    expect(manualPairs).toHaveLength(countByKey.get("york")!);
    expect(manualPairs).toEqual([[3, 2]]);
    const notFoundPairs = _pickRowPairs({
      numberedRows: result.numberedRows,
      locationMatch: LOCATION_MATCH_NOT_FOUND,
    });
    expect(notFoundPairs).toHaveLength(countByKey.get("789, ghost rd, quito")!);
    expect(notFoundPairs).toEqual([[5, 4]]);
    _expectLocationSchemaBoundary(result);
  });

  it("matches the exact same physical row IDs after renaming, retyping, and dictionary-converting stored address columns", async () => {
    const result = await runLocationJoinKeysScenario({
      datasetId: PROJECTED_DATASET_ID,
      storedSql: CORE_STORED_SQL,
      addressColumns: CORE_ADDRESS_COLUMNS,
      columnReplacements: ADDRESS_PROJECTION_REPLACEMENTS,
      buildFoundRows: buildCoreFoundLocationRows,
    });

    expect(_projectOutcomes(result.publicRows)).toEqual(EXPECTED_CORE_OUTCOMES);
    expect(_projectOutcomes(result.numberedRows)).toEqual(
      EXPECTED_CORE_OUTCOMES,
    );
    expect(
      result.numberedRows.map((row) => {
        return Number(row.file_row_number);
      }),
    ).toEqual([0, 1, 2, 3, 4, 5]);
    expect(result.publicRows[0]).toMatchObject({
      row_id: 1,
      building_code: "12",
      street_display: "  MaIN\t St ",
      city: "North Yorkshire",
      city_original: " YORK ",
      latitude: 53.9591,
      longitude: -1.0815,
      location_match: "address",
    });
    expect(result.publicRows[4]).toMatchObject({
      row_id: 5,
      building_code: "789",
      street_display: "Ghost Rd",
      city: "Pichincha",
      city_original: "Quito",
      latitude: null,
      longitude: null,
      location_match: LOCATION_MATCH_NOT_FOUND,
    });
    expect(_expectLocationSchemaBoundary(result)).not.toContain(
      "city_original",
    );
    expect(result.rawRows[0]).toEqual({
      row_id: 1,
      building_code: "12",
      street_display: "  MaIN\t St ",
      city: " YORK ",
    });
  });

  it("joins quotes, non-ASCII text, and two unequal keys sharing their first 2,000 UTF-8 bytes without truncation or merging", async () => {
    const sharedPrefix = "a".repeat(2_000);
    const result = await runLocationJoinKeysScenario({
      datasetId: LONG_DATASET_ID,
      storedSql: `SELECT * FROM (VALUES
        (1, 'The "Grand" Plaza', 'O''Brien''s Lane'),
        (2, 'Calle Peña  45', 'Bogotá'),
        (3, ${quoteSqlLiteral(`${sharedPrefix}1`)}, ''),
        (4, ${quoteSqlLiteral(`${sharedPrefix}2`)}, '')
      ) AS t(row_id, street, city)`,
      addressColumns: ["street", "city"],
      buildFoundRows: (collected) => {
        return collected.addresses.map((row, index) => {
          return makeFoundLocationFixture({
            id: `60000000-0000-4000-8000-00000000001${index}` as GeocodedAddress.Id,
            addressKey: row.addressKey,
            addressText: row.addressText,
            latitude: (index + 1) * 10,
            longitude: -(index + 1) * 10,
          });
        });
      },
    });

    expect(result.collected.addresses).toHaveLength(4);
    expect(result.collected.rowCount).toBe(4);
    const expectedOrder = [
      [1, 40, -40, "address"],
      [2, 30, -30, "address"],
      [3, 10, -10, "address"],
      [4, 20, -20, "address"],
    ];
    expect(_projectOutcomes(result.publicRows)).toEqual(expectedOrder);
    expect(_projectOutcomes(result.numberedRows)).toEqual(expectedOrder);
    _expectLocationSchemaBoundary(result);
  });
});
