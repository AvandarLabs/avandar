import { beforeEach, describe, expect, it, vi } from "vitest";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { CategoryValueProperty } from "@/clients/maps/MapLayerSpatialQuery/CategoryValueProperty";
import {
  createQueryResult,
  createTextQueryColumn,
} from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot.fixtures";
import { MapSnapshotJson } from "@/clients/maps/MapSnapshot/MapSnapshotJson/MapSnapshotJson";
import { createLayerGeometryCache } from "@/views/GisApp/layers/createLayerGeometryCache/createLayerGeometryCache";
import { makeLayerRender } from "@/views/GisApp/layers/useAvaMapRender/makeLayerRender";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import { createSnapshotLayerQueryStates } from "@/views/GisApp/MapViewer/createSnapshotLayerQueryStates/createSnapshotLayerQueryStates";
import { withDuckDb } from "../../../../../../tests/integration/queries/executedDuckDb";
import { compileTestSnapshot } from "./compileMapSnapshot.testHelpers";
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

/** Text in every row of the column whose name looks like a computed one. */
const UNRELATED_VALUE = "unrelated";

function _withColumnName(
  options: Readonly<{ column: QueryColumn.T; name: string }>,
): QueryColumn.T {
  const { column, name } = options;
  return {
    ...column,
    baseColumn: { ...column.baseColumn, name },
  } as QueryColumn.T;
}

/** A point layer with an empty popup, colored by a `code` column. */
function _createCodeColoredLayer(
  options: Readonly<{
    codeDataType: "varchar" | "bigint";
    categoryValues: readonly string[];
  }>,
): MapLayer.Standard {
  const base = createQueryableLayer();
  const textColumn = createTextQueryColumn("code");
  const codeColumn = {
    ...textColumn,
    baseColumn: { ...textColumn.baseColumn, dataType: options.codeDataType },
  } as QueryColumn.T;
  return {
    ...base,
    source: {
      ...base.source,
      queryColumns: [...base.source.queryColumns, codeColumn],
    },
    symbology: {
      type: "circle",
      radius: MapLayer.defaultSymbolRadius,
      stroke: { width: 1, color: "#ffffff" },
      color: {
        type: "categorical",
        value: { type: "queryColumn", column: codeColumn.id },
        categories: options.categoryValues.map((value) => {
          return { value, label: "", color: "#0072b2" };
        }),
        other: { color: "#969696", label: "Other" },
        noData: { color: "#ced4da", label: "" },
      },
    },
    popup: { columnIds: [], action: undefined },
  };
}

/**
 * A point layer whose WKT `shape` column is its geometry and whose BIGINT
 * `code` column colors it.
 */
function _createGeometryColoredLayer(): MapLayer.Standard {
  const base = createQueryableLayer();
  const shapeColumn = createTextQueryColumn("shape");
  const textCodeColumn = createTextQueryColumn("code");
  const codeColumn = {
    ...textCodeColumn,
    baseColumn: { ...textCodeColumn.baseColumn, dataType: "bigint" },
  } as QueryColumn.T;
  return {
    ...base,
    source: {
      ...base.source,
      queryColumns: [shapeColumn, codeColumn],
    },
    geoBinding: {
      type: "geometryColumn",
      column: shapeColumn.id,
      encoding: "wkt",
      family: "point",
      simplification: undefined,
      sourceCrs: undefined,
    },
    symbology: {
      type: "circle",
      radius: MapLayer.defaultSymbolRadius,
      stroke: { width: 1, color: "#ffffff" },
      color: {
        type: "categorical",
        value: { type: "queryColumn", column: codeColumn.id },
        categories: [
          { value: "9007199254740992", label: "", color: "#0072b2" },
          { value: "9007199254740993", label: "", color: "#e69f00" },
        ],
        other: { color: "#969696", label: "Other" },
        noData: { color: "#ced4da", label: "" },
      },
    },
    popup: { columnIds: [], action: undefined },
  };
}

/** Adds a queried text column to `layer` under `name`. */
function _withUnrelatedColumn(
  options: Readonly<{ layer: MapLayer.Standard; name: string }>,
): MapLayer.Standard {
  const { layer, name } = options;
  return {
    ...layer,
    source: {
      ...layer.source,
      queryColumns: [
        ...layer.source.queryColumns,
        _withColumnName({ column: createTextQueryColumn("notes"), name }),
      ],
    },
  };
}

/** Runs the layer's real SQL over one row per code, a degree apart. */
function _executeAgainstCodes(
  options: Readonly<{
    layer: MapLayer.T;
    codesSql: readonly string[];
    unrelatedColumnName: string;
  }>,
): void {
  const { layer, codesSql, unrelatedColumnName } = options;
  const valuesSql = codesSql.map((codeSql, index) => {
    return `(${index + 10}::DOUBLE, ${index + 20}::DOUBLE, ${codeSql}, '${UNRELATED_VALUE}')`;
  });
  runQueryMock.mockImplementation(async ({ rawSql }: { rawSql: string }) => {
    const rows = await withDuckDb(async (connection) => {
      await connection.run(
        `CREATE TABLE "${layer.source.dataSource!.id}" AS SELECT * FROM
          (VALUES ${valuesSql.join(", ")})
          AS t(lat, lon, code, "${unrelatedColumnName}")`,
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

/**
 * Runs the layer's real SQL over three WKT points. Two carry the BIGINT code
 * that a double cannot tell apart from its neighbor.
 */
function _executeAgainstShapePoints(layer: MapLayer.T): void {
  runQueryMock.mockImplementation(async ({ rawSql }: { rawSql: string }) => {
    const rows = await withDuckDb(async (connection) => {
      await connection.run("INSTALL spatial; LOAD spatial;");
      await connection.run(
        `CREATE TABLE "${layer.source.dataSource!.id}" AS SELECT * FROM
          (VALUES
            ('POINT (10 10)', 9007199254740992::BIGINT),
            ('POINT (10.0001 10.0001)', 9007199254740992::BIGINT),
            ('POINT (-70 40)', 9007199254740993::BIGINT)
          ) AS t(shape, code)`,
      );
      return (await connection.runAndReadAll(rawSql)).getRowObjects();
    });
    return createQueryResult(rows);
  });
}

/** The label and count of each legend entry the public page draws. */
function _getPublicLegendCounts(
  snapshot: MapSnapshot,
): Array<readonly [string, number | undefined]> {
  const stored = MapSnapshotJson.fromJson(MapSnapshotJson.toJson(snapshot));
  const render = makeLayerRender({
    layer: stored.config.layers[0]!,
    layerQueryStates: createSnapshotLayerQueryStates(stored),
    geometryCache: createLayerGeometryCache(),
    jitterSalt: "",
  });
  return (render.legendUpdate?.entries ?? []).map((entry) => {
    return [entry.label, entry.count] as const;
  });
}

describe("compileMapSnapshot with a source column named like the computed category value", () => {
  beforeEach(() => {
    runQueryMock.mockReset();
  });

  it("colors a text column by its own values when no category value is computed", async () => {
    const colored = _createCodeColoredLayer({
      codeDataType: "varchar",
      categoryValues: ["CAN"],
    });
    const name = CategoryValueProperty.getNameFromLayer(colored)!;
    const layer = _withUnrelatedColumn({ layer: colored, name });
    _executeAgainstCodes({
      layer,
      codesSql: ["'CAN'"],
      unrelatedColumnName: name,
    });

    const snapshot = await compileTestSnapshot(compileMapSnapshot, [layer]);

    expect(_getPublicLegendCounts(snapshot)).toEqual([["CAN", 1]]);
    expect(JSON.stringify(snapshot.layers)).not.toContain(UNRELATED_VALUE);
  });

  it("keeps adjacent BIGINT categories apart", async () => {
    const colored = _createCodeColoredLayer({
      codeDataType: "bigint",
      categoryValues: ["9007199254740992", "9007199254740993"],
    });
    const name = CategoryValueProperty.getNameFromLayer(colored)!;
    const layer = _withUnrelatedColumn({ layer: colored, name });
    _executeAgainstCodes({
      layer,
      codesSql: ["9007199254740992::BIGINT", "9007199254740993::BIGINT"],
      unrelatedColumnName: name,
    });

    const snapshot = await compileTestSnapshot(compileMapSnapshot, [layer]);

    expect(_getPublicLegendCounts(snapshot)).toEqual([
      ["9007199254740992", 1],
      ["9007199254740993", 1],
    ]);
    expect(JSON.stringify(snapshot.layers)).not.toContain(UNRELATED_VALUE);
  });

  it("keeps adjacent BIGINT categories apart on a geometry-column layer", async () => {
    const colored = _createGeometryColoredLayer();
    const name = CategoryValueProperty.getNameFromLayer(colored)!;
    _executeAgainstShapePoints(colored);

    const snapshot = await compileTestSnapshot(compileMapSnapshot, [colored]);

    expect(snapshot.layers[0]?.categoryValueName).toBe(name);
    expect(_getPublicLegendCounts(snapshot)).toEqual([
      ["9007199254740992", 2],
      ["9007199254740993", 1],
    ]);
  });
});
