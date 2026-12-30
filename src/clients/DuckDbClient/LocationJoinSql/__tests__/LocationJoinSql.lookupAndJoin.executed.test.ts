/**
 * Executes `LocationJoinSql` lookup DDL, file-backed CSV ingest, and public
 * plus row-numbered joined views against real DuckDB to verify types, row
 * ordering, cardinality defense, empty lookups, and hostile CSV payloads.
 */

import { describe, expect, it } from "vitest";
import { getLocationLookupTableName } from "@/clients/DuckDbClient/duckDbSqlText";
import {
  CORE_STORED_SQL,
  executeLocationJoinScenario,
  readDuckDbRows,
} from "@/clients/DuckDbClient/LocationJoinSql/__tests__/LocationJoinSql.executed.fixtures";
import { LocationJoinSql } from "@/clients/DuckDbClient/LocationJoinSql/LocationJoinSql";

const CORE_LOOKUP_CSV = [
  "address_key,latitude,longitude,location_match",
  '"123 main st, bogota",4.6097,-74.0817,address',
  '"456 oak ave, lima",-12.0464,-77.0428,placed by hand',
  '"789 ghost rd, quito",,,not found',
  "",
].join("\n");

function _pickSchemaTail(
  schema: ReadonlyArray<Record<string, unknown>>,
): Array<Record<string, unknown>> {
  return schema.slice(-3).map((column) => {
    return {
      column_name: column.column_name,
      column_type: column.column_type,
      null: column.null,
    };
  });
}

describe("LocationJoinSql lookup and joined views, executed", () => {
  it("joins public and row-numbered views with exact nullable types, row order, and match states", async () => {
    const result = await executeLocationJoinScenario({
      config: {
        datasetName: "dataset-core",
        storedSql: CORE_STORED_SQL,
        lookupCsvText: CORE_LOOKUP_CSV,
        lookupRowCount: 3,
        addressColumns: ["street", "city"],
        reservedNames: ["row_id", "street", "city"],
      },
      read: async ({ connection }) => {
        return {
          publicRows: await readDuckDbRows({
            connection,
            sql: "SELECT * FROM public_view ORDER BY row_id",
          }),
          numberedRows: await readDuckDbRows({
            connection,
            sql: "SELECT * FROM rows_view ORDER BY file_row_number",
          }),
          publicSchema: await readDuckDbRows({
            connection,
            sql: "DESCRIBE public_view",
          }),
          numberedSchema: await readDuckDbRows({
            connection,
            sql: "DESCRIBE rows_view",
          }),
        };
      },
    });

    const { publicRows, numberedRows, publicSchema, numberedSchema } = result;
    expect(publicRows).toHaveLength(6);
    const numberedIds = numberedRows.map((row) => {
      return Number(row.file_row_number);
    });
    expect(numberedIds).toEqual([0, 1, 2, 3, 4, 5]);

    const publicColNames = publicSchema.map((column) => {
      return String(column.column_name);
    });
    const numberedColNames = numberedSchema.map((column) => {
      return String(column.column_name);
    });
    expect(publicColNames).not.toContain("__ava_address_key");
    expect(numberedColNames).not.toContain("__ava_address_key");
    expect(publicColNames).not.toContain("file_row_number");

    const expectedTail = [
      { column_name: "latitude", column_type: "DOUBLE", null: "YES" },
      { column_name: "longitude", column_type: "DOUBLE", null: "YES" },
      { column_name: "location_match", column_type: "VARCHAR", null: "YES" },
    ];
    expect(_pickSchemaTail(publicSchema)).toEqual(expectedTail);
    expect(_pickSchemaTail(numberedSchema)).toEqual(expectedTail);

    expect(
      publicRows.map((row) => {
        return [row.row_id, row.latitude, row.longitude, row.location_match];
      }),
    ).toEqual([
      [1, 4.6097, -74.0817, "address"],
      [2, 4.6097, -74.0817, "address"],
      [3, -12.0464, -77.0428, "placed by hand"],
      [4, null, null, "not found"],
      [5, null, null, null],
      [6, null, null, null],
    ]);
  });

  it("defends one-row-per-key cardinality against duplicate keys in CSV ingest and joined SELECT", async () => {
    const duplicateCsv = [
      "address_key,latitude,longitude,location_match",
      '"123 main st, bogota",4.6097,-74.0817,address',
      '"123 main st, bogota",4.6097,-74.0817,address',
      '"456 oak ave, lima",-12.0464,-77.0428,placed by hand',
      "",
    ].join("\n");
    const result = await executeLocationJoinScenario({
      config: {
        datasetName: "dataset-dups",
        storedSql: CORE_STORED_SQL,
        lookupCsvText: duplicateCsv,
        lookupRowCount: 3,
        addressColumns: ["street", "city"],
        reservedNames: ["row_id", "street", "city"],
      },
      read: async ({ connection, lookupTableName }) => {
        const countRows = await readDuckDbRows({
          connection,
          sql: `SELECT count(*)::INTEGER AS total FROM "${lookupTableName}"`,
        });
        await connection.run(
          `INSERT INTO "${lookupTableName}" VALUES ('123 main st, bogota', 4.6097, -74.0817, 'address')`,
        );
        const publicRows = await readDuckDbRows({
          connection,
          sql: "SELECT * FROM public_view ORDER BY row_id",
        });
        return { countRows, publicRows };
      },
    });

    expect(result.countRows).toEqual([{ total: 2 }]);
    expect(result.publicRows).toHaveLength(6);
  });

  it("preserves the typed lookup schema and null outputs for header-only CSV data", async () => {
    const result = await executeLocationJoinScenario({
      config: {
        datasetName: "dataset-empty",
        storedSql: CORE_STORED_SQL,
        lookupCsvText: "address_key,latitude,longitude,location_match",
        lookupRowCount: 0,
        addressColumns: ["street", "city"],
        reservedNames: ["row_id", "street", "city"],
      },
      read: async ({ connection, lookupTableName }) => {
        return {
          schema: await readDuckDbRows({
            connection,
            sql: `DESCRIBE "${lookupTableName}"`,
          }),
          rows: await readDuckDbRows({
            connection,
            sql: "SELECT latitude, longitude, location_match FROM public_view",
          }),
        };
      },
    });

    expect(
      result.schema.map((column) => {
        return [column.column_name, column.column_type];
      }),
    ).toEqual([
      ["address_key", "VARCHAR"],
      ["latitude", "DOUBLE"],
      ["longitude", "DOUBLE"],
      ["location_match", "VARCHAR"],
    ]);
    expect(result.rows).toHaveLength(6);
    result.rows.forEach((row) => {
      expect(row).toEqual({
        latitude: null,
        longitude: null,
        location_match: null,
      });
    });
  });

  it("reads commas, quotes, apostrophes, SQL-looking text, embedded newlines, CRLF, and zero coordinates as data", async () => {
    const lookupTableName = getLocationLookupTableName("dataset-hostile");
    const hostileCsv = [
      "address_key,latitude,longitude,location_match",
      '"apt 4, north wing",1.1,-2.2,address',
      '"the ""grand"" plaza",3.3,-4.4,street',
      `"o'brien's lane",5.5,-6.6,district`,
      `"x'; drop table ""${lookupTableName}""; --",7.7,-8.8,region`,
      '"null island",0,0,address',
      `"line1 line2",9.9,-10.1,"placed\nby hand"`,
      '"empty coords","","",not found',
      `"raw\nmultiline key",11.1,-12.2,address`,
      "",
    ].join("\r\n");

    const result = await executeLocationJoinScenario({
      config: {
        datasetName: "dataset-hostile",
        storedSql: `SELECT * FROM (VALUES
          (1, 'Apt 4, North Wing'),
          (2, 'The "Grand" Plaza'),
          (3, 'O''Brien''s Lane'),
          (4, 'x''; DROP TABLE "${lookupTableName}"; --'),
          (5, 'Null Island'),
          (6, 'Line1' || chr(10) || 'Line2'),
          (7, 'Empty Coords')
        ) AS t(row_id, street)`,
        lookupCsvText: hostileCsv,
        lookupRowCount: 8,
        addressColumns: ["street"],
        reservedNames: ["row_id", "street"],
      },
      read: async ({ connection, csvFileName }) => {
        return {
          insertSql: LocationJoinSql.buildInsertLookupRows({
            lookupTableName,
            csvFileName,
          }),
          multiline: await readDuckDbRows({
            connection,
            sql: `SELECT address_key FROM "${lookupTableName}" WHERE address_key LIKE '%multiline%'`,
          }),
          rows: await readDuckDbRows({
            connection,
            sql: "SELECT row_id, latitude, longitude, location_match FROM public_view ORDER BY row_id",
          }),
        };
      },
    });

    expect(result.insertSql).not.toContain("o'brien");
    expect(result.insertSql).not.toContain("DROP TABLE");
    expect(result.multiline).toEqual([{ address_key: "raw\nmultiline key" }]);
    expect(
      result.rows.map((row) => {
        return [row.row_id, row.latitude, row.longitude, row.location_match];
      }),
    ).toEqual([
      [1, 1.1, -2.2, "address"],
      [2, 3.3, -4.4, "street"],
      [3, 5.5, -6.6, "district"],
      [4, 7.7, -8.8, "region"],
      [5, 0, 0, "address"],
      [6, 9.9, -10.1, "placed\nby hand"],
      [7, null, null, "not found"],
    ]);
  });
});
