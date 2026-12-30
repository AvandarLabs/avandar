/**
 * Executes `LocationLookup.buildCsvText` round-trips through `LocationJoinSql`
 * and real DuckDB to verify escaping of commas, quotes, CR/LF, nulls, numeric
 * zero, empty lookup lists, and unmatched rows.
 */

import { describe, expect, it } from "vitest";
import {
  executeLocationJoinScenario,
  readDuckDbRows,
} from "@/clients/DuckDbClient/LocationJoinSql/__tests__/LocationJoinSql.executed.fixtures";
import {
  LOCATION_MATCH_NOT_FOUND,
  LOCATION_MATCH_PLACED_BY_HAND,
  LocationLookup,
} from "@/clients/qetl/QueryMediator/datasetLocations/LocationLookup/LocationLookup";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { Workspace } from "$/models/Workspace/Workspace";

const WORKSPACE_ID = "10000000-0000-4000-8000-000000000001" as Workspace.Id;
const DATASET_ID = "20000000-0000-4000-8000-000000000001" as Dataset.Id;

function _makeAddress(
  overrides: Partial<GeocodedAddress.T> &
    Readonly<{ id: GeocodedAddress.Id; addressKey: string }>,
): GeocodedAddress.T {
  return {
    __type: "GeocodedAddress",
    datasetId: DATASET_ID,
    workspaceId: WORKSPACE_ID,
    addressText: overrides.addressKey,
    status: "found",
    source: "provider",
    latitude: 1.5,
    longitude: -2.5,
    precision: "address",
    matchedLabel: undefined,
    matchedLevel: 0,
    confidence: 0.9,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("LocationLookup.buildCsvText with LocationJoinSql, executed", () => {
  it("round-trips commas, quotes, CR/LF, nulls, numeric zero, and unmatched rows", async () => {
    const addresses: readonly GeocodedAddress.T[] = [
      _makeAddress({
        id: "60000000-0000-4000-8000-000000000001" as GeocodedAddress.Id,
        addressKey: "apt 4, north wing",
        latitude: 1.1,
        longitude: -2.2,
        precision: "address",
      }),
      _makeAddress({
        id: "60000000-0000-4000-8000-000000000002" as GeocodedAddress.Id,
        addressKey: 'the "grand" plaza',
        latitude: 3.3,
        longitude: -4.4,
        precision: "street",
      }),
      _makeAddress({
        id: "60000000-0000-4000-8000-000000000003" as GeocodedAddress.Id,
        addressKey: "line1\r\nline2",
        latitude: 5.5,
        longitude: -6.6,
        source: "manual",
        precision: undefined,
      }),
      _makeAddress({
        id: "60000000-0000-4000-8000-000000000004" as GeocodedAddress.Id,
        addressKey: "789 ghost rd",
        status: "not_found",
        latitude: undefined,
        longitude: undefined,
        precision: undefined,
      }),
      _makeAddress({
        id: "60000000-0000-4000-8000-000000000005" as GeocodedAddress.Id,
        addressKey: "null island",
        latitude: 0,
        longitude: 0,
        precision: "district",
      }),
    ];

    const lookupCsvText = LocationLookup.buildCsvText(addresses);

    const result = await executeLocationJoinScenario({
      config: {
        datasetName: "dataset-csv-roundtrip",
        storedSql: `SELECT * FROM (VALUES
          (1, 'Apt 4, North Wing'),
          (2, 'The "Grand" Plaza'),
          (3, '789 Ghost Rd'),
          (4, 'Null Island'),
          (5, 'Unmatched Row')
        ) AS t(row_id, street)`,
        lookupCsvText,
        lookupRowCount: addresses.length,
        addressColumns: ["street"],
        reservedNames: ["row_id", "street"],
      },
      read: async ({ connection, lookupTableName }) => {
        return {
          crlfRow: await readDuckDbRows({
            connection,
            sql: `SELECT address_key, latitude, longitude, location_match FROM "${lookupTableName}" WHERE address_key LIKE 'line1%'`,
          }),
          joinedRows: await readDuckDbRows({
            connection,
            sql: "SELECT row_id, latitude, longitude, location_match FROM public_view ORDER BY row_id",
          }),
        };
      },
    });

    expect(result.crlfRow).toEqual([
      {
        address_key: "line1\r\nline2",
        latitude: 5.5,
        longitude: -6.6,
        location_match: LOCATION_MATCH_PLACED_BY_HAND,
      },
    ]);
    expect(
      result.joinedRows.map((row) => {
        return [row.row_id, row.latitude, row.longitude, row.location_match];
      }),
    ).toEqual([
      [1, 1.1, -2.2, "address"],
      [2, 3.3, -4.4, "street"],
      [3, null, null, LOCATION_MATCH_NOT_FOUND],
      [4, 0, 0, "district"],
      [5, null, null, null],
    ]);
  });

  it("round-trips an empty address list to three SQL NULLs per stored row", async () => {
    const lookupCsvText = LocationLookup.buildCsvText([]);

    const rows = await executeLocationJoinScenario({
      config: {
        datasetName: "dataset-csv-empty",
        storedSql: `SELECT * FROM (VALUES (1, '123 Main St')) AS t(row_id, street)`,
        lookupCsvText,
        lookupRowCount: 0,
        addressColumns: ["street"],
        reservedNames: ["row_id", "street"],
      },
      read: async ({ connection }) => {
        return readDuckDbRows({
          connection,
          sql: "SELECT row_id, latitude, longitude, location_match FROM public_view ORDER BY row_id",
        });
      },
    });

    expect(rows).toEqual([
      { row_id: 1, latitude: null, longitude: null, location_match: null },
    ]);
  });
});
