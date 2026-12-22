import { Model } from "@avandar/models";
import { describe, expect, it } from "vitest";
import { uuid } from "$/lib/uuid";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { CategoryValueProperty } from "@/clients/maps/MapLayerSpatialQuery/CategoryValueProperty";
import { MapLayerSpatialFeatureProperties } from "@/clients/maps/MapLayerSpatialQuery/MapLayerSpatialQuery.constants";
import { buildColumnCardinalitySql } from "@/clients/queries/ColumnDistinctValues/buildColumnCardinalitySql/buildColumnCardinalitySql";
import { buildColumnDistinctValuesSql } from "@/clients/queries/ColumnDistinctValues/buildColumnDistinctValuesSql/buildColumnDistinctValuesSql";
import { parseColumnCardinalityRow } from "@/clients/queries/ColumnDistinctValues/parseColumnCardinalityRow/parseColumnCardinalityRow";
import { parseColumnDistinctValuesRows } from "@/clients/queries/ColumnDistinctValues/parseColumnDistinctValuesRows/parseColumnDistinctValuesRows";
import { classifyLayerGeometry } from "@/views/GisApp/layers/useAvaMapRender/classifyLayerGeometry/classifyLayerGeometry";
import { withDuckDb } from "../../../../../tests/integration/queries/executedDuckDb";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DuckDBConnection } from "@duckdb/node-api";

function _makeBigIntColumn(name: string): QueryColumn.T {
  const now = new Date().toISOString();
  const baseColumn = Model.make("DatasetColumn", {
    id: uuid<DatasetColumn.Id>(),
    datasetId: uuid<Dataset.Id>(),
    workspaceId: uuid<Workspace.Id>(),
    createdAt: now,
    updatedAt: now,
    name,
    originalName: name,
    originalDataType: AvaDataType.toDuckDbTypeSql("bigint"),
    dataType: "bigint",
    detectedDataType: AvaDataType.toDuckDbTypeSql("bigint"),
    description: undefined,
    columnIdx: 0,
  });
  return QueryColumn.makeFromDatasetColumn(baseColumn);
}

describe("ColumnDistinctValues SQL executed", () => {
  it("strips tabs and newlines in both distinct-values and cardinality SQL with zero blank or duplicate categories", async () => {
    const distinctSql = buildColumnDistinctValuesSql({
      relation: {
        type: "table",
        tableName: "whitespace_rows",
        columnName: "label",
      },
      dataType: "varchar",
      limit: 10,
    });
    const cardinalitySql = buildColumnCardinalitySql({
      relation: { type: "table", tableName: "whitespace_rows" },
      columns: [{ index: 0, columnName: "label" }],
    });

    const { distinctRows, cardinalityRow } = await withDuckDb(
      async (connection: DuckDBConnection) => {
        await connection.run(`
          CREATE TABLE whitespace_rows AS SELECT * FROM (VALUES
            (E'\\t'),
            (E'\\n'),
            (E' \\r\\n\\t '),
            ('A'),
            (E'A\\t'),
            (E'\\n A '),
            (NULL)
          ) AS t(label);
        `);
        const distinctResult = await connection.runAndReadAll(distinctSql);
        const cardinalityResult =
          await connection.runAndReadAll(cardinalitySql);
        return {
          distinctRows: distinctResult.getRowObjects(),
          cardinalityRow: cardinalityResult.getRowObjects()[0],
        };
      },
    );

    const parsedDistinct = parseColumnDistinctValuesRows(distinctRows);
    const parsedCardinality = parseColumnCardinalityRow({
      row: cardinalityRow,
      columnNames: ["label"],
    });

    expect(parsedDistinct.values).toEqual([{ value: "A", count: 3 }]);
    expect(parsedDistinct.totalDistinctCount).toBe(1);
    expect(parsedCardinality).toEqual({ label: 1 });
  });

  it("keeps adjacent unsafe BIGINT values distinct through SQL, parser, and classifyLayerGeometry", async () => {
    const distinctSql = buildColumnDistinctValuesSql({
      relation: {
        type: "table",
        tableName: "bigint_rows",
        columnName: "external_id",
      },
      dataType: "bigint",
      limit: 10,
    });

    const { distinctRows, featureRows } = await withDuckDb(
      async (connection: DuckDBConnection) => {
        await connection.run(`
          CREATE TABLE bigint_rows AS SELECT * FROM (VALUES
            (9007199254740992::BIGINT),
            (9007199254740992::BIGINT),
            (9007199254740993::BIGINT)
          ) AS t(external_id);
        `);
        const distinctResult = await connection.runAndReadAll(distinctSql);
        const featureResult = await connection.runAndReadAll(
          `SELECT CAST("external_id" AS VARCHAR) AS "category_value" FROM bigint_rows`,
        );
        return {
          distinctRows: distinctResult.getRowObjects(),
          featureRows: featureResult.getRowObjects(),
        };
      },
    );

    const parsed = parseColumnDistinctValuesRows(distinctRows);
    expect(parsed.values).toEqual([
      { value: "9007199254740992", count: 2 },
      { value: "9007199254740993", count: 1 },
    ]);

    const col = _makeBigIntColumn("external_id");
    const base = MapLayer.makeEmpty("BigInt Layer");
    const layer: MapLayer.T = {
      ...base,
      source: { ...base.source, queryColumns: [col] },
      symbology: {
        type: "circle",
        radius: MapLayer.defaultSymbolRadius,
        stroke: { width: 1, color: "#ffffff" },
        color: {
          type: "categorical",
          value: { type: "queryColumn", column: col.id },
          categories: [
            { value: parsed.values[0]!.value, label: "", color: "#0072b2" },
            { value: parsed.values[1]!.value, label: "", color: "#e69f00" },
          ],
          other: { color: "#969696", label: "" },
          noData: { color: "#ced4da", label: "" },
        },
      },
    };

    const classified = classifyLayerGeometry({
      layer,
      hasQueryData: true,
      geometry: {
        drops: [],
        error: undefined,
        featureCollection: {
          type: "FeatureCollection",
          features: featureRows.map((row, index) => {
            return {
              type: "Feature",
              id: index,
              geometry: { type: "Point", coordinates: [index, index] },
              properties: {
                [CategoryValueProperty.getNameFromLayer(layer)!]:
                  row.category_value,
              },
            };
          }),
        },
      },
    });

    expect(
      classified.geometry.featureCollection.features.map((f) => {
        return f.properties?.[MapLayerSpatialFeatureProperties.classIndex];
      }),
    ).toEqual([0, 0, 1]);
    expect(classified.legendUpdate?.entries).toEqual([
      { type: "value", color: "#0072b2", label: "9007199254740992", count: 2 },
      { type: "value", color: "#e69f00", label: "9007199254740993", count: 1 },
    ]);
  });
});
