import { Model } from "@avandar/models";
import { DuckDBTypeId } from "@duckdb/node-api";
import * as arrow from "apache-arrow";
import { match } from "ts-pattern";
import { describe, expect, it } from "vitest";
import { uuid } from "$/lib/uuid";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { arrowTableToJS } from "@/clients/DuckDbClient/duckDbArrowResults/duckDbArrowResults";
import { CategoryValueProperty } from "@/clients/maps/MapLayerSpatialQuery/CategoryValueProperty";
import { compileLatLngLayerSourceSql } from "@/clients/maps/MapLayerSpatialQuery/compileLatLngLayerSourceSql/compileLatLngLayerSourceSql";
import { withEmptyOverlay } from "@/clients/maps/MapLayerSpatialQuery/compileMapLayerSpatialQuery/__tests__/compileMapLayerSpatialQuery.fixtures";
import { compileMapLayerSpatialQuery } from "@/clients/maps/MapLayerSpatialQuery/compileMapLayerSpatialQuery/compileMapLayerSpatialQuery";
import {
  MapLayerSpatialFeatureProperties,
  MapLayerSpatialQueryColumns,
} from "@/clients/maps/MapLayerSpatialQuery/MapLayerSpatialQuery.constants";
import { buildColumnCardinalitySql } from "@/clients/queries/ColumnDistinctValues/buildColumnCardinalitySql/buildColumnCardinalitySql";
import { buildColumnDistinctValuesSql } from "@/clients/queries/ColumnDistinctValues/buildColumnDistinctValuesSql/buildColumnDistinctValuesSql";
import { parseColumnCardinalityRow } from "@/clients/queries/ColumnDistinctValues/parseColumnCardinalityRow/parseColumnCardinalityRow";
import { parseColumnDistinctValuesRows } from "@/clients/queries/ColumnDistinctValues/parseColumnDistinctValuesRows/parseColumnDistinctValuesRows";
import { classifyLayerGeometry } from "@/views/GisApp/layers/useAvaMapRender/classifyLayerGeometry/classifyLayerGeometry";
import { withDuckDb } from "../../../../../tests/integration/queries/executedDuckDb";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ResolvedMapLayerMetadata } from "@/clients/maps/MapLayerSpatialQuery/MapLayerSpatialQuery.types";
import type { DuckDBConnection, DuckDBResultReader } from "@duckdb/node-api";

/** Table behind the point layers: an external id, a coordinate pair, and the point as WKT. */
const POINTS_TABLE_NAME = "bigint_points";

/** Two adjacent BIGINT ids that collapse to one double, and a third far away. */
const POINTS_TABLE_SQL = `
  CREATE TABLE ${POINTS_TABLE_NAME} AS SELECT * FROM (VALUES
    (9007199254740992::BIGINT, 10.0::DOUBLE, 10.0::DOUBLE, 'POINT (10 10)'),
    (9007199254740992::BIGINT, 10.0001::DOUBLE, 10.0001::DOUBLE, 'POINT (10.0001 10.0001)'),
    (9007199254740993::BIGINT, -70.0::DOUBLE, 40.0::DOUBLE, 'POINT (-70 40)')
  ) AS t(external_id, latitude, longitude, shape);
`;

/** Label table read by the distinct-values and cardinality queries in the padding tests. */
const LABEL_TABLE_NAME = "label_rows";
const LABEL_DISTINCT_SQL = buildColumnDistinctValuesSql({
  relation: { type: "table", tableName: LABEL_TABLE_NAME, columnName: "label" },
  dataType: "varchar",
  limit: 10,
});
const LABEL_CARDINALITY_SQL = buildColumnCardinalitySql({
  relation: { type: "table", tableName: LABEL_TABLE_NAME },
  columns: [{ index: 0, columnName: "label" }],
});

type PointFeature = Parameters<
  typeof classifyLayerGeometry
>[0]["geometry"]["featureCollection"]["features"][number];

function _toArrowType(typeId: DuckDBTypeId): arrow.DataType {
  return match(typeId)
    .with(DuckDBTypeId.BIGINT, () => {
      return new arrow.Int64();
    })
    .with(DuckDBTypeId.DOUBLE, () => {
      return new arrow.Float64();
    })
    .otherwise(() => {
      return new arrow.Utf8();
    });
}

/**
 * Builds the Arrow table the browser's DuckDB returns for a query, typing each
 * column from its DuckDB type. BIGINT arrives as Int64, so `arrowTableToJS`
 * converts it to a number the same way the app does.
 */
function _readArrowTable(
  reader: DuckDBResultReader,
): arrow.Table<Record<string, arrow.DataType>> {
  const columns = reader.getColumnsJS();
  const vectorEntries = reader.columnNames().map((columnName, index) => {
    const vector = arrow.vectorFromArray(
      columns[index] ?? [],
      _toArrowType(reader.columnTypeId(index)),
    );
    return [columnName, vector] as const;
  });
  return new arrow.Table(Object.fromEntries(vectorEntries));
}

/** A dataset whose id is its table name, as `structuredQueryToSql` names a dataset's table. */
function _makePointsDataset(): Dataset.T {
  return Model.make("Dataset", {
    id: POINTS_TABLE_NAME,
    name: POINTS_TABLE_NAME,
  }) as Dataset.T;
}

function _makePointsColumn(
  options: Readonly<{
    dataset: Dataset.T;
    name: string;
    dataType: AvaDataType.T;
  }>,
): QueryColumn.T {
  const { dataset, name, dataType } = options;
  const now = new Date().toISOString();
  const baseColumn = Model.make("DatasetColumn", {
    id: uuid<DatasetColumn.Id>(),
    datasetId: dataset.id,
    workspaceId: uuid<Workspace.Id>(),
    createdAt: now,
    updatedAt: now,
    name,
    originalName: name,
    originalDataType: AvaDataType.toDuckDbTypeSql(dataType),
    dataType,
    detectedDataType: AvaDataType.toDuckDbTypeSql(dataType),
    description: undefined,
    columnIdx: 0,
  });
  return QueryColumn.makeFromDatasetColumn(baseColumn);
}

/** A point layer whose circles are colored by the BIGINT column `categoryColumn`. */
function _makeCategoricalPointLayer(
  options: Readonly<{
    dataset: Dataset.T;
    queryColumns: readonly QueryColumn.T[];
    geoBinding: MapLayer.GeoBinding;
    categoryColumn: QueryColumn.T;
  }>,
): MapLayer.T {
  const { dataset, queryColumns, geoBinding, categoryColumn } = options;
  const base = MapLayer.makeEmpty("BigInt Layer");
  return {
    ...base,
    source: {
      ...base.source,
      dataSource: dataset,
      queryColumns: [...queryColumns],
    },
    geoBinding,
    symbology: {
      type: "circle",
      radius: MapLayer.defaultSymbolRadius,
      stroke: { width: 1, color: "#ffffff" },
      color: {
        type: "categorical",
        value: { type: "queryColumn", column: categoryColumn.id },
        categories: [
          { value: "9007199254740992", label: "", color: "#0072b2" },
          { value: "9007199254740993", label: "", color: "#e69f00" },
        ],
        other: { color: "#969696", label: "" },
        noData: { color: "#ced4da", label: "" },
      },
    },
  };
}

/**
 * Classifies the features by the layer's category property, then expects the
 * two adjacent BIGINT ids in separate classes, labeled with their exact text.
 */
function _expectSeparateCategoryClasses(
  options: Readonly<{ layer: MapLayer.T; features: PointFeature[] }>,
): void {
  const { layer, features } = options;
  const classified = classifyLayerGeometry({
    layer,
    hasQueryData: true,
    geometry: {
      drops: [],
      error: undefined,
      featureCollection: { type: "FeatureCollection", features },
    },
  });

  expect(
    classified.geometry.featureCollection.features.map((feature) => {
      return feature.properties?.[MapLayerSpatialFeatureProperties.classIndex];
    }),
  ).toEqual([0, 0, 1]);
  expect(classified.legendUpdate?.entries).toEqual([
    { type: "value", color: "#0072b2", label: "9007199254740992", count: 2 },
    { type: "value", color: "#e69f00", label: "9007199254740993", count: 1 },
  ]);
}

/** Runs the distinct-values and cardinality queries over a label table that `createTableSql` builds. */
async function _readLabelCategories(createTableSql: string): Promise<{
  parsedDistinct: ReturnType<typeof parseColumnDistinctValuesRows>;
  parsedCardinality: Record<string, number>;
}> {
  return await withDuckDb(async (connection: DuckDBConnection) => {
    await connection.run(createTableSql);
    const distinctResult = await connection.runAndReadAll(LABEL_DISTINCT_SQL);
    const cardinalityResult = await connection.runAndReadAll(
      LABEL_CARDINALITY_SQL,
    );
    return {
      parsedDistinct: parseColumnDistinctValuesRows(
        distinctResult.getRowObjects(),
      ),
      parsedCardinality: parseColumnCardinalityRow({
        row: cardinalityResult.getRowObjects()[0],
        columnNames: ["label"],
      }),
    };
  });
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

  it("merges values that differ only by a non-breaking space or byte order mark into one category", async () => {
    const { parsedDistinct, parsedCardinality } = await _readLabelCategories(`
      CREATE TABLE ${LABEL_TABLE_NAME} AS SELECT * FROM (VALUES
        ('Clinic'), ('Clinic'), ('Clinic\u00A0'), ('\uFEFFClinic'), ('Hospital')
      ) AS t(label);
    `);

    expect(parsedDistinct.values).toEqual([
      { value: "Clinic", count: 4 },
      { value: "Hospital", count: 1 },
    ]);
    expect(parsedCardinality).toEqual({ label: 2 });
  });

  it("counts strings made only of non-breaking, narrow, byte order mark, or ideographic spaces as no category", async () => {
    const { parsedDistinct, parsedCardinality } = await _readLabelCategories(`
      CREATE TABLE ${LABEL_TABLE_NAME} AS SELECT * FROM (VALUES
        ('A'), ('A\u00A0'), ('A\u202F'), ('\u00A0'), ('\u202F'), ('\uFEFF'), ('\u3000'), (NULL)
      ) AS t(label);
    `);

    expect(parsedDistinct.values).toEqual([{ value: "A", count: 3 }]);
    expect(parsedDistinct.totalDistinctCount).toBe(1);
    expect(parsedCardinality).toEqual({ label: 1 });
  });

  it("keeps adjacent unsafe BIGINT values as separate distinct values after Arrow conversion", async () => {
    const distinctSql = buildColumnDistinctValuesSql({
      relation: {
        type: "table",
        tableName: "bigint_rows",
        columnName: "external_id",
      },
      dataType: "bigint",
      limit: 10,
    });

    const distinctRows = await withDuckDb(
      async (connection: DuckDBConnection) => {
        await connection.run(`
          CREATE TABLE bigint_rows AS SELECT * FROM (VALUES
            (9007199254740992::BIGINT),
            (9007199254740992::BIGINT),
            (9007199254740993::BIGINT)
          ) AS t(external_id);
        `);
        const distinctResult = await connection.runAndReadAll(distinctSql);
        return arrowTableToJS(_readArrowTable(distinctResult)).data;
      },
    );

    const parsed = parseColumnDistinctValuesRows(distinctRows);
    expect(parsed.values).toEqual([
      { value: "9007199254740992", count: 2 },
      { value: "9007199254740993", count: 1 },
    ]);
  });

  it("keeps adjacent unsafe BIGINT values in separate classes through the lat/lng projection", async () => {
    const dataset = _makePointsDataset();
    const externalId = _makePointsColumn({
      dataset,
      name: "external_id",
      dataType: "bigint",
    });
    const latitude = _makePointsColumn({
      dataset,
      name: "latitude",
      dataType: "double",
    });
    const longitude = _makePointsColumn({
      dataset,
      name: "longitude",
      dataType: "double",
    });
    const layer = _makeCategoricalPointLayer({
      dataset,
      queryColumns: [externalId, latitude, longitude],
      geoBinding: {
        type: "latLngColumns",
        latitude: latitude.id,
        longitude: longitude.id,
      },
      categoryColumn: externalId,
    });
    const source = compileLatLngLayerSourceSql({
      layer,
      overlay: { aoi: undefined, timeRange: undefined },
      spatialFilterEnvelopeSql: undefined,
    });
    if (source?.type !== "rows") {
      throw new Error("The lat/lng layer compiled no row source");
    }
    const categoryName = CategoryValueProperty.getNameFromLayer(layer)!;

    const rows = await withDuckDb(async (connection: DuckDBConnection) => {
      await connection.run(POINTS_TABLE_SQL);
      const result = await connection.runAndReadAll(source.sql);
      return arrowTableToJS(_readArrowTable(result)).data;
    });
    const features = rows.map((row, index): PointFeature => {
      return {
        type: "Feature",
        id: index,
        geometry: {
          type: "Point",
          coordinates: [
            Number(row[source.longitudeColumnName]),
            Number(row[source.latitudeColumnName]),
          ],
        },
        properties: { [categoryName]: row[categoryName] },
      };
    });

    _expectSeparateCategoryClasses({ layer, features });
  });

  it("keeps adjacent unsafe BIGINT values in separate classes through the geometry JSON projection", async () => {
    const dataset = _makePointsDataset();
    const externalId = _makePointsColumn({
      dataset,
      name: "external_id",
      dataType: "bigint",
    });
    const shape = _makePointsColumn({
      dataset,
      name: "shape",
      dataType: "varchar",
    });
    const layer = _makeCategoricalPointLayer({
      dataset,
      queryColumns: [shape, externalId],
      geoBinding: {
        type: "geometryColumn",
        column: shape.id,
        encoding: "wkt",
        family: "point",
        simplification: undefined,
        sourceCrs: undefined,
      },
      categoryColumn: externalId,
    });
    const metadata: ResolvedMapLayerMetadata = {
      type: "resolved",
      sourceColumnNames: new Map([
        [shape.id, "shape"],
        [externalId.id, "external_id"],
      ]),
      boundary: undefined,
      aggregationMeasureColumnName: undefined,
      normalizationDenominator: undefined,
      disputedStatusColumn: undefined,
    };
    const plan = compileMapLayerSpatialQuery(
      withEmptyOverlay({
        layer,
        metadata,
        zoomBand: 7,
        simplificationReferenceLatitude: 38.9,
      }),
    );

    const envelopeRows = await withDuckDb(
      async (connection: DuckDBConnection) => {
        await connection.run("INSTALL spatial; LOAD spatial;");
        await connection.run(POINTS_TABLE_SQL);
        const result = await connection.runAndReadAll(plan.rawSql);
        return arrowTableToJS(_readArrowTable(result)).data;
      },
    );
    const featureCollection = JSON.parse(
      String(envelopeRows[0]?.[MapLayerSpatialQueryColumns.featureCollection]),
    );

    _expectSeparateCategoryClasses({
      layer,
      features: featureCollection.features,
    });
  });
});
