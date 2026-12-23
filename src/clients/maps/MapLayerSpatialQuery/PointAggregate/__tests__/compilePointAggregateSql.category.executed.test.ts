import { describe, expect, it } from "vitest";
import { compilePointAggregateSql } from "@/clients/maps/MapLayerSpatialQuery/PointAggregate/compilePointAggregateSql";
import { PointAggregateProperties } from "@/clients/maps/MapLayerSpatialQuery/PointAggregate/PointAggregate.constants";
import { withDuckDb } from "../../../../../../tests/integration/queries/executedDuckDb";
import type { DuckDBConnection } from "@duckdb/node-api";

/** Output column the aggregate writes each cell's category to. */
const CATEGORY_PROPERTY_NAME = "cell_category";

describe("compilePointAggregateSql category projection executed", () => {
  it("projects trimmed mode into the requested property for a text categoryColumn and ignores blank/tab/newline strings", async () => {
    const sql = compilePointAggregateSql({
      sourceSql: `SELECT * FROM (VALUES
        (10.0000, 10.0000, E' Clinic\\t'),
        (10.0001, 10.0001, 'Clinic'),
        (10.0002, 10.0002, E'\\t'),
        (10.0003, 10.0003, E'\\n'),
        (-70.0000, 40.0000, E'\\n Hospital ')
      ) AS t(lon, lat, facility_type)`,
      latitudeColumnName: "lat",
      longitudeColumnName: "lon",
      cellsAcross: 32,
      categoryColumn: {
        columnName: "facility_type",
        propertyName: CATEGORY_PROPERTY_NAME,
        isText: true,
      },
    });

    const rows = await withDuckDb(async (connection: DuckDBConnection) => {
      const result = await connection.runAndReadAll(sql);
      return result.getRowObjects();
    });

    expect(rows).toHaveLength(2);
    const categories = rows
      .map((row) => {
        return String(row[CATEGORY_PROPERTY_NAME]);
      })
      .sort();
    expect(categories).toEqual(["Clinic", "Hospital"]);
  });

  it("projects untrimmed mode into the requested property for a non-text categoryColumn", async () => {
    const sql = compilePointAggregateSql({
      sourceSql: `SELECT * FROM (VALUES
        (10.0000, 10.0000, 2),
        (10.0001, 10.0001, 2),
        (10.0002, 10.0002, 1)
      ) AS t(lon, lat, tier)`,
      latitudeColumnName: "lat",
      longitudeColumnName: "lon",
      cellsAcross: 32,
      categoryColumn: {
        columnName: "tier",
        propertyName: CATEGORY_PROPERTY_NAME,
        isText: false,
      },
    });

    const rows = await withDuckDb(async (connection: DuckDBConnection) => {
      const result = await connection.runAndReadAll(sql);
      return result.getRowObjects();
    });

    expect(rows).toHaveLength(1);
    expect(Number(rows[0]?.[CATEGORY_PROPERTY_NAME])).toBe(2);
  });

  it("projects both sum(value) and mode(category) without collision when categoryColumn matches valueColumnName or is named point_count", async () => {
    const sameColumnSql = compilePointAggregateSql({
      sourceSql: `SELECT * FROM (VALUES
        (10.0000, 10.0000, 2),
        (10.0001, 10.0001, 2),
        (10.0002, 10.0002, 5)
      ) AS t(lon, lat, deaths)`,
      latitudeColumnName: "lat",
      longitudeColumnName: "lon",
      cellsAcross: 32,
      valueColumnName: "deaths",
      categoryColumn: {
        columnName: "deaths",
        propertyName: CATEGORY_PROPERTY_NAME,
        isText: false,
      },
    });
    const pointCountNamedSql = compilePointAggregateSql({
      sourceSql: `SELECT * FROM (VALUES
        (10.0000, 10.0000, 'Clinic'),
        (10.0001, 10.0001, 'Clinic'),
        (10.0002, 10.0002, 'Lab')
      ) AS t(lon, lat, point_count)`,
      latitudeColumnName: "lat",
      longitudeColumnName: "lon",
      cellsAcross: 32,
      categoryColumn: {
        columnName: "point_count",
        propertyName: CATEGORY_PROPERTY_NAME,
        isText: true,
      },
    });

    const { sameColumnRows, pointCountNamedRows } = await withDuckDb(
      async (connection: DuckDBConnection) => {
        const first = await connection.runAndReadAll(sameColumnSql);
        const second = await connection.runAndReadAll(pointCountNamedSql);
        return {
          sameColumnRows: first.getRowObjects(),
          pointCountNamedRows: second.getRowObjects(),
        };
      },
    );

    expect(sameColumnRows).toHaveLength(1);
    expect(Number(sameColumnRows[0]?.deaths)).toBe(9);
    expect(Number(sameColumnRows[0]?.[CATEGORY_PROPERTY_NAME])).toBe(2);

    expect(pointCountNamedRows).toHaveLength(1);
    expect(Number(pointCountNamedRows[0]?.point_count)).toBe(3);
    expect(pointCountNamedRows[0]?.[CATEGORY_PROPERTY_NAME]).toBe("Clinic");
  });

  it("preserves exact decimal text for adjacent unsafe BIGINT category values", async () => {
    const sql = compilePointAggregateSql({
      sourceSql: `SELECT * FROM (VALUES
        (10.0000, 10.0000, 9007199254740992::BIGINT),
        (-70.0000, 40.0000, 9007199254740993::BIGINT)
      ) AS t(lon, lat, external_id)`,
      latitudeColumnName: "lat",
      longitudeColumnName: "lon",
      cellsAcross: 32,
      categoryColumn: {
        columnName: "external_id",
        propertyName: CATEGORY_PROPERTY_NAME,
        isText: false,
        isBigInt: true,
      },
    });

    const rows = await withDuckDb(async (connection: DuckDBConnection) => {
      const result = await connection.runAndReadAll(sql);
      return result.getRowObjects();
    });

    const values = rows
      .map((row) => {
        return String(row[CATEGORY_PROPERTY_NAME]);
      })
      .sort();
    expect(values).toEqual(["9007199254740992", "9007199254740993"]);
  });

  it("projects the most common category after trimming padding from text values", async () => {
    const sql = compilePointAggregateSql({
      sourceSql: `SELECT * FROM (VALUES
        (10.0000, 10.0000, 'Clinic'),
        (10.0001, 10.0001, 'Clinic\u00A0'),
        (10.0002, 10.0002, 'Clinic\u00A0'),
        (-70.0000, 40.0000, 'Hospital')
      ) AS t(lon, lat, facility_type)`,
      latitudeColumnName: "lat",
      longitudeColumnName: "lon",
      cellsAcross: 32,
      categoryColumn: {
        columnName: "facility_type",
        propertyName: CATEGORY_PROPERTY_NAME,
        isText: true,
      },
    });

    const rows = await withDuckDb(async (connection: DuckDBConnection) => {
      const result = await connection.runAndReadAll(sql);
      return result.getRowObjects();
    });

    const clinicCell = rows.find((row) => {
      return Number(row[PointAggregateProperties.pointCount]) === 3;
    });
    expect(clinicCell?.[CATEGORY_PROPERTY_NAME]).toBe("Clinic");
  });

  it("projects a null category for a cell whose text values are all blank", async () => {
    const sql = compilePointAggregateSql({
      sourceSql: `SELECT * FROM (VALUES
        (10.0000, 10.0000, '\u00A0'),
        (10.0001, 10.0001, '\u3000'),
        (-70.0000, 40.0000, 'Hospital')
      ) AS t(lon, lat, facility_type)`,
      latitudeColumnName: "lat",
      longitudeColumnName: "lon",
      cellsAcross: 32,
      categoryColumn: {
        columnName: "facility_type",
        propertyName: CATEGORY_PROPERTY_NAME,
        isText: true,
      },
    });

    const rows = await withDuckDb(async (connection: DuckDBConnection) => {
      const result = await connection.runAndReadAll(sql);
      return result.getRowObjects();
    });

    const blankCell = rows.find((row) => {
      return Number(row[PointAggregateProperties.pointCount]) === 2;
    });
    expect(blankCell?.[CATEGORY_PROPERTY_NAME]).toBeNull();
  });
});
