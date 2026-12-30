import { beforeEach, describe, expect, it, vi } from "vitest";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { POINT_AGGREGATE_ROW_THRESHOLD } from "@/clients/maps/MapLayerSpatialQuery/PointAggregate/PointAggregate.constants";
import {
  createQueryResult,
  createTextQueryColumn,
} from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot.fixtures";
import { createLayerGeometryCache } from "@/views/GisApp/layers/createLayerGeometryCache/createLayerGeometryCache";
import { makeLayerRender } from "@/views/GisApp/layers/useAvaMapRender/makeLayerRender";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import { createSnapshotLayerQueryStates } from "@/views/GisApp/MapViewer/createSnapshotLayerQueryStates/createSnapshotLayerQueryStates";
import { withDuckDb } from "../../../../../../tests/integration/queries/executedDuckDb";
import {
  compileTestSnapshot,
  getFeatures,
  JITTER,
} from "./compileMapSnapshot.testHelpers";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";

const { runQueryMock } = vi.hoisted(() => {
  return { runQueryMock: vi.fn() };
});

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runQueryMock } };
});

// Only layers that cannot compile their own SQL use this. Its real module
// imports Lingui macros, which the executed test config does not transform.
vi.mock(
  "@/clients/queries/runStructuredQueryWithMetadata/runStructuredQueryWithMetadata",
  () => {
    return { runStructuredQueryWithMetadata: vi.fn() };
  },
);

const { compileMapSnapshot } =
  await import("@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot");

/** A name map queries once gave the category value they compute. */
const RESERVED_NAME = "__avandar_category_value";
const EXACT_LATITUDE = 42.175;
const EXACT_LONGITUDE = -71.25;
const ROW_COUNT = POINT_AGGREGATE_ROW_THRESHOLD + 1;

function _withReservedName(column: QueryColumn.T): QueryColumn.T {
  return {
    ...column,
    baseColumn: { ...column.baseColumn, name: RESERVED_NAME },
  } as QueryColumn.T;
}

/** A displaced point layer whose latitude column has the reserved name. */
function _createReservedLatitudeLayer(): MapLayer.Standard {
  const base = createQueryableLayer();
  const [latitude, longitude] = base.source.queryColumns;
  return {
    ...base,
    sensitivity: JITTER,
    source: {
      ...base.source,
      queryColumns: [
        _withReservedName(latitude!),
        longitude!,
        createTextQueryColumn("country"),
      ],
    },
    popup: { columnIds: [], action: undefined },
  };
}

/** The layer as it is: a new layer already has a single color. */
function _withSingleColor(layer: MapLayer.Standard): MapLayer.T {
  return layer;
}

function _withCountryCategories(layer: MapLayer.Standard): MapLayer.T {
  return {
    ...layer,
    symbology: {
      type: "circle",
      radius: MapLayer.defaultSymbolRadius,
      stroke: { width: 1, color: "#ffffff" },
      color: {
        type: "categorical",
        value: {
          type: "queryColumn",
          column: layer.source.queryColumns[2]!.id,
        },
        categories: [
          { value: "USA", label: "", color: "#0072b2" },
          { value: "CAN", label: "", color: "#e69f00" },
        ],
        other: { color: "#969696", label: "" },
        noData: { color: "#ced4da", label: "" },
      },
    },
  };
}

/** A point layer whose popup is empty and whose color column is `name`. */
function _createReservedColorLayer(name: string): MapLayer.T {
  const base = createQueryableLayer();
  return _withCountryCategories({
    ...base,
    source: {
      ...base.source,
      queryColumns: [...base.source.queryColumns, createTextQueryColumn(name)],
    },
    popup: { columnIds: [], action: undefined },
  });
}

/**
 * Runs the layer's real SQL over rows that all sit at one exact point. The
 * layer queries its latitude, longitude, and country columns in that order.
 */
function _executeAgainstCoincidentRows({
  layer,
  rowCount = ROW_COUNT,
}: Readonly<{ layer: MapLayer.T; rowCount?: number }>): void {
  const [latitudeName, longitudeName, countryName] =
    layer.source.queryColumns.map(QueryColumn.getDerivedColumnName);
  runQueryMock.mockImplementation(async ({ rawSql }: { rawSql: string }) => {
    const rows = await withDuckDb(async (connection) => {
      await connection.run(
        `CREATE TABLE "${layer.source.dataSource!.id}" AS
          SELECT ${EXACT_LATITUDE}::DOUBLE AS "${latitudeName}",
            ${EXACT_LONGITUDE}::DOUBLE AS "${longitudeName}",
            'CAN' AS "${countryName}"
          FROM range(${rowCount})`,
      );
      return (await connection.runAndReadAll(rawSql)).getRowObjects();
    });
    return createQueryResult(
      rows.map((row): UnknownRow => {
        return Object.fromEntries(
          Object.entries(row).map(([name, value]) => {
            return [name, typeof value === "bigint" ? Number(value) : value];
          }),
        );
      }),
    );
  });
}

/** Every number anywhere in `value`, including ones written as text. */
function _collectNumbers(value: unknown): number[] {
  return (JSON.stringify(value).match(/-?\d+\.\d+/g) ?? []).map(Number);
}

describe("compileMapSnapshot with a coordinate column named like a category value", () => {
  beforeEach(() => {
    runQueryMock.mockReset();
  });

  it.each([
    { colorType: "single", withColor: _withSingleColor },
    { colorType: "categorical", withColor: _withCountryCategories },
  ])(
    "publishes no exact latitude for an aggregated, displaced layer ($colorType color)",
    async ({ withColor }) => {
      const layer = withColor(_createReservedLatitudeLayer());
      _executeAgainstCoincidentRows({ layer });

      const snapshot = await compileTestSnapshot(compileMapSnapshot, [layer]);

      expect(snapshot.layers[0]!.aggregation?.aggregatedRowCount).toBe(
        ROW_COUNT,
      );
      expect(getFeatures(snapshot)).toHaveLength(1);
      expect(
        _collectNumbers(snapshot).filter((number) => {
          return Math.abs(number - EXACT_LATITUDE) < 1e-9;
        }),
      ).toEqual([]);
    },
  );

  it("still colors an aggregated cell by its most common category, in the snapshot and on the public page", async () => {
    const layer = _withCountryCategories(_createReservedLatitudeLayer());
    _executeAgainstCoincidentRows({ layer });

    const snapshot = await compileTestSnapshot(compileMapSnapshot, [layer]);

    expect(getFeatures(snapshot)[0]!.properties).toMatchObject({
      __avandar_class_index: 1,
    });
    const publicRender = makeLayerRender({
      layer: snapshot.config.layers[0]!,
      layerQueryStates: createSnapshotLayerQueryStates(snapshot),
      geometryCache: createLayerGeometryCache(),
      jitterSalt: "",
    });
    expect(
      publicRender.featureCollection.features[0]!.properties,
    ).toMatchObject({ __avandar_class_index: 1 });
    expect(snapshot.config.layers[0]!.legend.entries).toEqual([
      { type: "value", color: "#0072b2", label: "USA", count: 0 },
      { type: "value", color: "#e69f00", label: "CAN", count: 1 },
    ]);
  });
});

describe("compileMapSnapshot with a hidden color column named like a render property", () => {
  beforeEach(() => {
    runQueryMock.mockReset();
  });

  it.each(["point_count", "__avandar_value"])(
    "publishes the class but not the value of a color column named %s",
    async (name) => {
      const layer = _createReservedColorLayer(name);
      _executeAgainstCoincidentRows({ layer, rowCount: 1 });

      const snapshot = await compileTestSnapshot(compileMapSnapshot, [layer]);

      expect(getFeatures(snapshot)[0]!.properties).toEqual({
        __avandar_class_index: 1,
      });
    },
  );

  it("still publishes a cell's row count when the color column is named point_count", async () => {
    const layer = _createReservedColorLayer("point_count");
    _executeAgainstCoincidentRows({ layer });

    const snapshot = await compileTestSnapshot(compileMapSnapshot, [layer]);

    expect(getFeatures(snapshot)[0]!.properties).toEqual({
      __avandar_class_index: 1,
      point_count: ROW_COUNT,
      point_count_abbreviated: "10k",
    });
  });
});
