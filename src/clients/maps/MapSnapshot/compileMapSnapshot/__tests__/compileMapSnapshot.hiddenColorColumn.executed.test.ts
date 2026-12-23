import { prop } from "@avandar/utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { POINT_AGGREGATE_ROW_THRESHOLD } from "@/clients/maps/MapLayerSpatialQuery/PointAggregate/PointAggregate.constants";
import {
  createQueryResult,
  createTextQueryColumn,
} from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot.fixtures";
import { MapSnapshotJson } from "@/clients/maps/MapSnapshot/MapSnapshotJson/MapSnapshotJson";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import { getMapViewerPopupFromClick } from "@/views/GisApp/MapViewer/getMapViewerPopupFromClick/getMapViewerPopupFromClick";
import { withDuckDb } from "../../../../../../tests/integration/queries/executedDuckDb";
import {
  compileTestSnapshot,
  getFeatures,
} from "./compileMapSnapshot.testHelpers";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";
import type { MapSnapshot } from "@/clients/maps/MapSnapshot/MapSnapshot.types";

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

type ColorColumn = {
  dataType: "varchar" | "bigint" | "double";

  /** The categories to color by. A column without any is graduated. */
  categories: string[] | undefined;

  /** The color value at each location, as SQL. */
  valuesSql: string[];

  /** A value that neither the layer's legend nor its popup shows. */
  privateValue: string;

  /** The class each location is drawn in. */
  classIndexes: number[];

  /** The count of each legend entry. */
  legendCounts: number[];
};

type GeometryType = "latLng" | "wkt";

const TEXT_COLOR: ColorColumn = {
  dataType: "varchar",
  categories: ["USA"],
  valuesSql: ["'USA'", "'999 Private Road'"],
  privateValue: "999 Private Road",
  classIndexes: [0, 1],
  legendCounts: [1, 1],
};

const BIGINT_COLOR: ColorColumn = {
  dataType: "bigint",
  categories: ["9007199254740992"],
  valuesSql: ["9007199254740992::BIGINT", "9007199254740993::BIGINT"],
  privateValue: "9007199254740993",
  classIndexes: [0, 1],
  legendCounts: [1, 1],
};

const GRADUATED_COLOR: ColorColumn = {
  dataType: "double",
  categories: undefined,
  valuesSql: ["1.5::DOUBLE", "7.125::DOUBLE", "40.25::DOUBLE"],
  privateValue: "7.125",
  classIndexes: [0, 0, 1],
  legendCounts: [2, 1],
};

const POINT_PROPERTY_NAMES = ["__avandar_class_index", "facility_name"];
const COUNT_PROPERTY_NAMES = ["point_count", "point_count_abbreviated"];
const CELL_PROPERTY_NAMES = ["__avandar_class_index", ...COUNT_PROPERTY_NAMES];

function _createColor(
  options: Readonly<{ color: ColorColumn; columnId: QueryColumn.Id }>,
): Exclude<MapLayer.Color, { type: "single" }> {
  const { color, columnId } = options;
  const noData = { color: "#ced4da", label: "" };
  return color.categories
    ? {
        type: "categorical",
        value: { type: "queryColumn", column: columnId },
        categories: color.categories.map((value) => {
          return { value, label: "", color: "#0072b2" };
        }),
        other: { color: "#969696", label: "Other" },
        noData,
      }
    : {
        type: "graduated",
        value: { type: "queryColumn", column: columnId },
        ramp: ["#eff3ff", "#08519c"],
        classification: { method: "equalInterval", classCount: 2 },
        normalization: undefined,
        noData,
        classLabels: [undefined, undefined],
      };
}

/**
 * A point layer that queries `facility_name` and `code`, is colored by
 * `code`, and shows only `facility_name` in its popup.
 */
function _createCodeColoredLayer(
  options: Readonly<{ color: ColorColumn; geometryType: GeometryType }>,
): MapLayer.Standard {
  const { color, geometryType } = options;
  const base = createQueryableLayer();
  const shapeColumn = createTextQueryColumn("shape");
  const nameColumn = createTextQueryColumn("facility_name");
  const textColumn = createTextQueryColumn("code");
  const codeColumn = {
    ...textColumn,
    baseColumn: { ...textColumn.baseColumn, dataType: color.dataType },
  } as QueryColumn.T;
  const isWkt = geometryType === "wkt";
  return {
    ...base,
    source: {
      ...base.source,
      queryColumns: [
        ...(isWkt ? [shapeColumn] : base.source.queryColumns),
        nameColumn,
        codeColumn,
      ],
    },
    geoBinding: isWkt
      ? {
          type: "geometryColumn",
          column: shapeColumn.id,
          encoding: "wkt",
          family: "point",
          simplification: undefined,
          sourceCrs: undefined,
        }
      : base.geoBinding,
    symbology: {
      type: "circle",
      radius: MapLayer.defaultSymbolRadius,
      stroke: { width: 1, color: "#ffffff" },
      color: _createColor({ color, columnId: codeColumn.id }),
    },
    popup: { columnIds: [nameColumn.id], action: undefined },
  };
}

/** A layer sized by `code`, and also colored by it when `isColored`. */
function _createSizedLayer(
  options: Readonly<{ geometryType: GeometryType; isColored: boolean }>,
): MapLayer.Standard {
  const { geometryType, isColored } = options;
  const color = GRADUATED_COLOR;
  const base = _createCodeColoredLayer({ color, geometryType });
  const columnId = base.source.queryColumns.at(-1)!.id;
  return {
    ...base,
    symbology: {
      type: "proportionalSymbol",
      value: columnId,
      minRadius: 4,
      maxRadius: 20,
      scale: "sqrt",
      stroke: { width: 1, color: "#ffffff" },
      color: isColored
        ? _createColor({ color, columnId })
        : { type: "single", color: "#0072b2" },
    },
  };
}

/**
 * Runs the layer's real SQL over rows at one location per color value. The
 * locations are far enough apart that each one is its own aggregated cell.
 */
function _executeAgainstLocations(
  options: Readonly<{
    layer: MapLayer.T;
    valuesSql: readonly string[];
    rowsPerLocation: number;
  }>,
): void {
  const { layer, valuesSql, rowsPerLocation } = options;
  const locationsSql = valuesSql.map((valueSql, index) => {
    return `(${index * 30 + 5}, ${index * 60 + 5}, 'Clinic ${index}', ${valueSql})`;
  });
  runQueryMock.mockImplementation(async ({ rawSql }: { rawSql: string }) => {
    const rows = await withDuckDb(async (connection) => {
      await connection.run("INSTALL spatial; LOAD spatial;");
      await connection.run(
        `CREATE TABLE "${layer.source.dataSource!.id}" AS
          SELECT lat::DOUBLE AS lat, lon::DOUBLE AS lon, facility_name, code,
            'POINT (' || lon || ' ' || lat || ')' AS shape
          FROM (VALUES ${locationsSql.join(", ")})
            AS t(lat, lon, facility_name, code), range(${rowsPerLocation})`,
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

/** Publishes `layer` and reads it back from the file the public page loads. */
async function _publishAndRead(
  options: Readonly<{
    layer: MapLayer.T;
    valuesSql: readonly string[];
    rowsPerLocation?: number;
  }>,
): Promise<{ fileText: string; stored: MapSnapshot }> {
  const { layer, valuesSql, rowsPerLocation = 1 } = options;
  _executeAgainstLocations({ layer, valuesSql, rowsPerLocation });
  const fileText = MapSnapshotJson.toJson(
    await compileTestSnapshot(compileMapSnapshot, [layer]),
  );
  return { fileText, stored: MapSnapshotJson.fromJson(fileText) };
}

function _getSortedClassIndexes(snapshot: MapSnapshot): unknown[] {
  return getFeatures(snapshot)
    .map((feature) => {
      return feature.properties?.__avandar_class_index;
    })
    .sort();
}

function _getSavedLegendCounts(snapshot: MapSnapshot): unknown[] {
  return snapshot.config.layers[0]!.legend.entries.map(prop("count"));
}

/** The distinct sets of property names the published features carry. */
function _getPropertyNameSets(snapshot: MapSnapshot): string[][] {
  const nameSets = getFeatures(snapshot).map((feature) => {
    return JSON.stringify(Object.keys(feature.properties ?? {}).sort());
  });
  return [...new Set(nameSets)].map((nameSet) => {
    return JSON.parse(nameSet) as string[];
  });
}

/** The popup values the public page shows for the first published feature. */
function _getPublicPopupValues(snapshot: MapSnapshot): Record<string, string> {
  const popup = getMapViewerPopupFromClick({
    config: snapshot.config,
    feature: getFeatures(snapshot)[0]!,
    renderedLayerId: MapLayerIds.toLayerId(snapshot.config.layers[0]!.id),
    placesDatasetIds: new Set(),
    categoryValueNames: new Map(),
  });
  return Object.fromEntries(
    popup!.rows.map((row) => {
      return [row.name, row.value];
    }),
  );
}

describe("compileMapSnapshot with a paint column its popup leaves out", () => {
  beforeEach(() => {
    runQueryMock.mockReset();
  });

  it.each([
    { name: "text", color: TEXT_COLOR, geometryType: "latLng" },
    { name: "BIGINT", color: BIGINT_COLOR, geometryType: "latLng" },
    { name: "graduated", color: GRADUATED_COLOR, geometryType: "latLng" },
    { name: "text", color: TEXT_COLOR, geometryType: "wkt" },
    { name: "BIGINT", color: BIGINT_COLOR, geometryType: "wkt" },
    { name: "graduated", color: GRADUATED_COLOR, geometryType: "wkt" },
  ] as const)(
    "publishes the class but not the value of $name color on a $geometryType layer",
    async ({ color, geometryType }) => {
      const { fileText, stored } = await _publishAndRead({
        layer: _createCodeColoredLayer({ color, geometryType }),
        valuesSql: color.valuesSql,
      });

      expect(_getSortedClassIndexes(stored)).toEqual(color.classIndexes);
      expect(_getSavedLegendCounts(stored)).toEqual(color.legendCounts);
      expect(_getPropertyNameSets(stored)).toEqual([POINT_PROPERTY_NAMES]);
      expect(fileText).not.toContain(color.privateValue);
    },
  );

  it.each([
    { name: "text", color: TEXT_COLOR },
    { name: "BIGINT", color: BIGINT_COLOR },
  ])(
    "publishes the class but not the value of $name color on an aggregated layer",
    async ({ color }) => {
      const { fileText, stored } = await _publishAndRead({
        layer: _createCodeColoredLayer({ color, geometryType: "latLng" }),
        valuesSql: color.valuesSql,
        rowsPerLocation: POINT_AGGREGATE_ROW_THRESHOLD + 1,
      });

      expect(_getSortedClassIndexes(stored)).toEqual(color.classIndexes);
      expect(_getSavedLegendCounts(stored)).toEqual(color.legendCounts);
      expect(_getPropertyNameSets(stored)).toEqual([CELL_PROPERTY_NAMES]);
      expect(fileText).not.toContain(color.privateValue);
    },
  );

  it("refuses to publish when the column also sizes the layer's symbols", async () => {
    await expect(
      _publishAndRead({
        layer: _createSizedLayer({ geometryType: "latLng", isColored: true }),
        valuesSql: GRADUATED_COLOR.valuesSql,
      }),
    ).rejects.toMatchObject({ reason: "sizesAndColorsByHiddenColumn" });
  });

  it.each([
    { geometryType: "latLng", rowsPerLocation: 1, names: ["facility_name"] },
    { geometryType: "wkt", rowsPerLocation: 1, names: ["facility_name"] },
    {
      geometryType: "latLng",
      rowsPerLocation: POINT_AGGREGATE_ROW_THRESHOLD + 1,
      names: COUNT_PROPERTY_NAMES,
    },
  ] as const)(
    "publishes no value of a column that only sizes a $geometryType layer with $rowsPerLocation row(s) per location",
    async ({ geometryType, rowsPerLocation, names }) => {
      const { stored } = await _publishAndRead({
        layer: _createSizedLayer({ geometryType, isColored: false }),
        valuesSql: GRADUATED_COLOR.valuesSql,
        rowsPerLocation,
      });

      expect(_getPropertyNameSets(stored)).toEqual([names]);
    },
  );
});

describe("compileMapSnapshot with a BIGINT color column its popup shows", () => {
  beforeEach(() => {
    runQueryMock.mockReset();
  });

  it.each([
    { geometryType: "latLng", popup: "all" },
    { geometryType: "latLng", popup: "listed" },
    { geometryType: "wkt", popup: "all" },
    { geometryType: "wkt", popup: "listed" },
  ] as const)(
    "publishes the column once for a $geometryType layer whose popup fields are $popup",
    async ({ geometryType, popup }) => {
      const base = _createCodeColoredLayer({
        color: BIGINT_COLOR,
        geometryType,
      });
      const listedIds = base.source.queryColumns.slice(-2).map(prop("id"));
      const { stored } = await _publishAndRead({
        layer: {
          ...base,
          popup: {
            columnIds: popup === "all" ? "all" : listedIds,
            action: undefined,
          },
        },
        valuesSql: ["7::BIGINT"],
      });

      expect(_getPublicPopupValues(stored)).toEqual({
        facility_name: "Clinic 0",
        code: "7",
      });
      expect(_getPropertyNameSets(stored)).toEqual([
        ["__avandar_class_index", "code", "facility_name"],
      ]);
    },
  );
});
