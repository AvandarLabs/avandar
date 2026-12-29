/**
 * Executes `LocationJoinSql` against real DuckDB for colliding physical column
 * names, renames, failing `TRY_CAST` projections, dictionary conversions with
 * kept copies, and live lookup-table replacement.
 */

import { describe, expect, it } from "vitest";
import { quoteSqlLiteral } from "@avandar/utils/sql";
import { getParquetProjectionClauses } from "@/clients/DuckDbClient/duckDbSqlText";
import {
  EMPTY_PROJECTION_CLAUSES,
  executeLocationJoinScenario,
  readDuckDbRows,
  replaceLookupCsv,
} from "@/clients/DuckDbClient/LocationJoinSql/__tests__/LocationJoinSql.executed.fixtures";
import { LocationJoinSql } from "@/clients/DuckDbClient/LocationJoinSql/LocationJoinSql";
import type { ColumnConversion } from "$/models/dataDictionaries/ColumnConversion/ColumnConversion";
import type { DuckDbLoadParquetOptions } from "@/clients/DuckDbClient/duckDbClientOperations";

const DISTRICT_CONVERSION: ColumnConversion.T = {
  datasetColumnId: "col-district",
  direction: "decode",
  pairs: [
    { code: "1", label: "North", acceptedSpellings: [], isMissing: false },
    { code: "2", label: "South", acceptedSpellings: [], isMissing: false },
  ],
  isOrdered: false,
  overrides: [],
  keepsOriginalAs: "district_original",
  outputDataType: "varchar",
  inputDataType: undefined,
};

const PROJECTION_REPLACEMENTS: NonNullable<
  DuckDbLoadParquetOptions["columnReplacements"]
> = {
  street: { alias: "street_name" },
  building: { dataType: "INTEGER" },
  district: { valueMapping: DISTRICT_CONVERSION },
};

const REPLACED_LOOKUP_CSV = [
  "address_key,latitude,longitude,location_match",
  '"123 main st, annex b, 1",10.25,-20.5,street',
  '"456 oak ave, tower 2, 2",30.75,-40.125,placed by hand',
  "",
].join("\n");

describe("LocationJoinSql projections and collisions, executed", () => {
  it("keeps physical address_key, __ava_address_key, and stored latitude intact beside renamed outputs", async () => {
    const rows = await executeLocationJoinScenario({
      config: {
        datasetName: "dataset-collide",
        storedSql: `SELECT * FROM (VALUES
          (1, '123 Main St', 'user-key', 'user-h1', 'user-h2', '42.5', 'raw-match')
        ) AS t(row_id, street, address_key, "__ava_address_key", note, latitude, location_match)`,
        lookupCsvText:
          'address_key,latitude,longitude,location_match\n"123 main st",4.6097,-74.0817,address\n',
        lookupRowCount: 1,
        addressColumns: ["street"],
        projectionClauses: getParquetProjectionClauses({
          latitude: { dataType: "DOUBLE" },
          note: { alias: "__AVA_ADDRESS_KEY_2" },
        }),
        outputColumnNames: {
          latitude: "location_latitude",
          longitude: "location_longitude",
          locationMatch: "location_match_2",
        },
        reservedNames: [
          "row_id",
          "street",
          "address_key",
          "__ava_address_key",
          "note",
          "__AVA_ADDRESS_KEY_2",
          "latitude",
          "location_match",
        ],
      },
      read: async ({ connection }) => {
        return readDuckDbRows({
          connection,
          sql: "SELECT * FROM public_view",
        });
      },
    });

    expect(rows).toEqual([
      {
        row_id: 1,
        street: "123 Main St",
        address_key: "user-key",
        __ava_address_key: "user-h1",
        location_match: "raw-match",
        latitude: 42.5,
        __AVA_ADDRESS_KEY_2: "user-h2",
        location_latitude: 4.6097,
        location_longitude: -74.0817,
        location_match_2: "address",
      },
    ]);
  });

  it("joins cleanly when every stored column is excluded and replaced by an alias", async () => {
    const rows = await executeLocationJoinScenario({
      config: {
        datasetName: "dataset-single-col",
        storedSql: `SELECT '123 Main St' AS street`,
        lookupCsvText:
          'address_key,latitude,longitude,location_match\n"123 main st",4.6097,-74.0817,address\n',
        lookupRowCount: 1,
        addressColumns: ["street"],
        projectionClauses: getParquetProjectionClauses({
          street: { alias: "street_name" },
        }),
        reservedNames: ["street", "street_name"],
      },
      read: async ({ connection }) => {
        return readDuckDbRows({
          connection,
          sql: "SELECT * FROM public_view",
        });
      },
    });

    expect(rows).toEqual([
      {
        street_name: "123 Main St",
        latitude: 4.6097,
        longitude: -74.0817,
        location_match: "address",
      },
    ]);
  });

  it("matches the same values across rename, failing TRY_CAST, dictionary conversion, and lookup replacement", async () => {
    const result = await executeLocationJoinScenario({
      config: {
        datasetName: "dataset-proj",
        storedSql: `SELECT * FROM (VALUES
          (1, '123 Main St', 'Annex B', '1'),
          (2, '456 Oak Ave', 'Tower 2', '2')
        ) AS t(row_id, street, building, district)`,
        lookupCsvText: [
          "address_key,latitude,longitude,location_match",
          '"123 main st, annex b, 1",4.6097,-74.0817,address',
          '"456 oak ave, tower 2, 2",,,not found',
          "",
        ].join("\n"),
        lookupRowCount: 2,
        addressColumns: ["street", "building", "district"],
        projectionClauses: getParquetProjectionClauses(PROJECTION_REPLACEMENTS),
        reservedNames: [
          "row_id",
          "street",
          "building",
          "district",
          "street_name",
          "district_original",
        ],
      },
      read: async (context) => {
        const { connection, lookupTableName, parquetPath, locationJoin } =
          context;
        const baselineSql = LocationJoinSql.buildJoinedSelect({
          sourceSql: `read_parquet(${quoteSqlLiteral(parquetPath)})`,
          projectionClauses: EMPTY_PROJECTION_CLAUSES,
          lookupTableName,
          locationJoin,
          reservedNames: ["row_id", "street", "building", "district"],
        });
        const baseline = await readDuckDbRows({
          connection,
          sql: `SELECT latitude, longitude, location_match FROM (${baselineSql}) ORDER BY row_id`,
        });
        const projected = await readDuckDbRows({
          connection,
          sql: "SELECT * FROM public_view ORDER BY row_id",
        });
        await replaceLookupCsv({
          connection,
          dir: context.dir,
          lookupTableName,
          csvText: REPLACED_LOOKUP_CSV,
        });
        const afterPublic = await readDuckDbRows({
          connection,
          sql: "SELECT latitude, longitude, location_match FROM public_view ORDER BY row_id",
        });
        const afterNumbered = await readDuckDbRows({
          connection,
          sql: "SELECT latitude, longitude, location_match FROM rows_view ORDER BY file_row_number",
        });
        return { baseline, projected, afterPublic, afterNumbered };
      },
    });

    expect(result.projected).toEqual([
      {
        row_id: 1,
        street_name: "123 Main St",
        building: null,
        district: "North",
        district_original: "1",
        latitude: 4.6097,
        longitude: -74.0817,
        location_match: "address",
      },
      {
        row_id: 2,
        street_name: "456 Oak Ave",
        building: null,
        district: "South",
        district_original: "2",
        latitude: null,
        longitude: null,
        location_match: "not found",
      },
    ]);
    expect(
      result.projected.map((row) => {
        return {
          latitude: row.latitude,
          longitude: row.longitude,
          location_match: row.location_match,
        };
      }),
    ).toEqual(result.baseline);

    const expectedReplaced = [
      { latitude: 10.25, longitude: -20.5, location_match: "street" },
      { latitude: 30.75, longitude: -40.125, location_match: "placed by hand" },
    ];
    expect(result.afterPublic).toEqual(expectedReplaced);
    expect(result.afterNumbered).toEqual(expectedReplaced);
  });
});
