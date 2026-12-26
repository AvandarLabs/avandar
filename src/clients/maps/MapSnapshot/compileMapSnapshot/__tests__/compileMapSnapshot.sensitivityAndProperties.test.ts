import { prop } from "@avandar/utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createBufferLayer,
  createFeature,
  createGeometryLayer,
  createSchoolLayer,
  createTextQueryColumn,
  getDistanceMeters,
  SCHOOL_POSITION,
  UNIT_CELL,
} from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot.fixtures";
import { SensitivityViolationError } from "@/views/GisApp/layers/SensitivityViolationError";
import {
  AGGREGATE_ONLY,
  compileTestSnapshot,
  createGridBinOfPoints,
  getFeatures,
  getFirstPoint,
  getSentSql,
  JITTER,
  mockDuckDb,
  SCHOOL_ROW,
} from "./compileMapSnapshot.testHelpers";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";

const { runQueryMock } = vi.hoisted(() => {
  return { runQueryMock: vi.fn() };
});

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runQueryMock } };
});

const { compileMapSnapshot } =
  await import("@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot");

/** A number column named `name`. */
function _createNumberColumn(name: string): QueryColumn.T {
  const textColumn = createTextQueryColumn(name);
  return {
    ...textColumn,
    baseColumn: { ...textColumn.baseColumn, dataType: "double" },
  } as QueryColumn.T;
}

describe("compileMapSnapshot sensitivity", () => {
  beforeEach(() => {
    runQueryMock.mockReset();
  });

  it("publishes a displaced lat/lng layer's points inside its radius, never at the source", async () => {
    mockDuckDb(runQueryMock, { rows: [SCHOOL_ROW] });

    const point = getFirstPoint(
      await compileTestSnapshot(compileMapSnapshot, [
        createSchoolLayer(JITTER),
      ]),
    );

    expect(point).not.toEqual([...SCHOOL_POSITION]);
    expect(getDistanceMeters(SCHOOL_POSITION, point)).toBeLessThanOrEqual(
      JITTER.radiusMeters + 1,
    );
  });

  it("publishes a displaced geometry layer's points inside its radius, never at the source", async () => {
    mockDuckDb(runQueryMock, {
      features: [
        createFeature({ type: "Point", coordinates: [...SCHOOL_POSITION] }),
      ],
    });

    const point = getFirstPoint(
      await compileTestSnapshot(compileMapSnapshot, [
        createGeometryLayer({ family: "point", sensitivity: JITTER }),
      ]),
    );

    expect(point).not.toEqual([...SCHOOL_POSITION]);
    expect(getDistanceMeters(SCHOOL_POSITION, point)).toBeLessThanOrEqual(
      JITTER.radiusMeters + 1,
    );
  });

  it("refuses to publish a displaced layer that draws polygons", async () => {
    mockDuckDb(runQueryMock, { features: [createFeature(UNIT_CELL)] });

    await expect(
      compileTestSnapshot(compileMapSnapshot, [
        createGeometryLayer({ family: "polygon", sensitivity: JITTER }),
      ]),
    ).rejects.toBeInstanceOf(SensitivityViolationError);
  });

  it("refuses to publish rings drawn around displaced points", async () => {
    const points = createGeometryLayer({
      family: "point",
      sensitivity: JITTER,
    });
    mockDuckDb(runQueryMock, { features: [createFeature(UNIT_CELL)] });

    await expect(
      compileTestSnapshot(compileMapSnapshot, [
        { ...points, isVisible: false },
        createBufferLayer(points),
      ]),
    ).rejects.toBeInstanceOf(SensitivityViolationError);
  });

  it("publishes only areas for an aggregate-only layer", async () => {
    mockDuckDb(runQueryMock, {
      features: [createFeature(UNIT_CELL, { point_count: 6 })],
    });

    const snapshot = await compileTestSnapshot(compileMapSnapshot, [
      createGridBinOfPoints(),
    ]);

    expect(
      getFeatures(snapshot).map((feature) => {
        return feature.geometry.type;
      }),
    ).toEqual(["Polygon"]);
  });

  it("refuses to publish a point from an aggregate-only layer", async () => {
    const layer = {
      ...createGeometryLayer({
        family: "point",
        sensitivity: { mode: "exact" },
      }),
      sensitivity: AGGREGATE_ONLY,
    } as MapLayer.T;
    mockDuckDb(runQueryMock, {
      features: [
        createFeature({ type: "Point", coordinates: [...SCHOOL_POSITION] }),
      ],
    });

    await expect(
      compileTestSnapshot(compileMapSnapshot, [layer]),
    ).rejects.toBeInstanceOf(SensitivityViolationError);
  });
});

describe("compileMapSnapshot properties", () => {
  beforeEach(() => {
    runQueryMock.mockReset();
  });

  it("keeps only a geometry layer's popup columns and the render properties", async () => {
    const base = createGeometryLayer({
      family: "point",
      sensitivity: { mode: "exact" },
    });
    const geometryColumn = base.source.queryColumns[0]!;
    const nameColumn = createTextQueryColumn("school_name");
    const layer: MapLayer.T = {
      ...base,
      source: {
        ...base.source,
        queryColumns: [...base.source.queryColumns, nameColumn],
      },
      popup: {
        columnIds: [geometryColumn.id, nameColumn.id],
        action: undefined,
      },
    };
    mockDuckDb(runQueryMock, {
      features: [
        createFeature(
          { type: "Point", coordinates: [...SCHOOL_POSITION] },
          {
            school_name: "PS 11",
            shape: "POINT (-73.9812 40.7514)",
            home_address: "1 Main St",
            __avandar_boundary_key: "NY-061",
            __avandar_internal_row: 7,
          },
        ),
      ],
    });

    const snapshot = await compileTestSnapshot(compileMapSnapshot, [layer]);

    expect(getFeatures(snapshot)[0]!.properties).toEqual({
      school_name: "PS 11",
    });
  });

  it("never publishes a lat/lng layer's coordinate columns, even when its popup lists them", async () => {
    mockDuckDb(runQueryMock, { rows: [SCHOOL_ROW] });

    const snapshot = await compileTestSnapshot(compileMapSnapshot, [
      createSchoolLayer({ mode: "exact" }),
    ]);

    expect(getFeatures(snapshot)[0]!.properties).toEqual({
      school_name: "PS 11",
    });
  });

  it("never publishes a coordinate column named like a property the renderer reads", async () => {
    const base = createSchoolLayer({ mode: "exact" });
    const [latitude, ...otherColumns] = base.source.queryColumns;
    const layer: MapLayer.T = {
      ...base,
      source: {
        ...base.source,
        queryColumns: [
          {
            ...latitude!,
            baseColumn: { ...latitude!.baseColumn, name: "__avandar_value" },
          } as QueryColumn.T,
          ...otherColumns,
        ],
      },
    };
    mockDuckDb(runQueryMock, {
      rows: [
        {
          __avandar_value: SCHOOL_ROW.lat,
          lon: SCHOOL_ROW.lon,
          school_name: "PS 11",
        },
      ],
    });

    const snapshot = await compileTestSnapshot(compileMapSnapshot, [layer]);

    expect(getFeatures(snapshot)[0]!.properties).toEqual({
      school_name: "PS 11",
    });
  });

  it.each([
    {
      reason: "its denominator is zero",
      normalization: { multiplier: 1 },
      unclassified: { __avandar_class_index: 1, __avandar_denominator: 0 },
      published: { __avandar_denominator: 0 },
    },
    {
      reason: "its value is not a number",
      normalization: undefined,
      unclassified: { __avandar_class_index: "12 cases" },
      published: {},
    },
  ] as const)(
    "never publishes a hidden color column named like the class index when $reason",
    async ({ normalization, unclassified, published }) => {
      const base = createGeometryLayer({
        family: "point",
        sensitivity: { mode: "exact" },
      });
      const [shapeColumn] = base.source.queryColumns;
      const casesColumn = _createNumberColumn("__avandar_class_index");
      const populationColumn = _createNumberColumn("population");
      const layer = {
        ...base,
        source: {
          ...base.source,
          queryColumns: [shapeColumn!, casesColumn, populationColumn],
        },
        symbology: {
          type: "circle",
          radius: 6,
          stroke: { width: 1, color: "#ffffff" },
          color: {
            type: "graduated",
            value: { type: "queryColumn", column: casesColumn.id },
            ramp: ["#eff3ff", "#08519c"],
            classification: { method: "equalInterval", classCount: 2 },
            normalization: normalization && {
              ...normalization,
              denominator: { type: "queryColumn", column: populationColumn.id },
            },
            noData: { color: "#ced4da", label: "" },
            classLabels: [undefined, undefined],
          },
        },
        popup: { columnIds: [], action: undefined },
      } as MapLayer.T;
      const point: GeoJSON.Point = {
        type: "Point",
        coordinates: [...SCHOOL_POSITION],
      };
      mockDuckDb(runQueryMock, {
        features: [
          createFeature(point, {
            __avandar_class_index: 40,
            __avandar_denominator: 10,
          }),
          createFeature(point, unclassified),
        ],
      });

      const snapshot = await compileTestSnapshot(compileMapSnapshot, [layer]);

      expect(getFeatures(snapshot).map(prop("properties"))).toEqual([
        { __avandar_class_index: 0, __avandar_denominator: 10 },
        published,
      ]);
    },
  );

  it("publishes every source column of a popup-all layer, as the viewer queries it", async () => {
    const base = createGeometryLayer({
      family: "point",
      sensitivity: { mode: "exact" },
    });
    const nameColumn = createTextQueryColumn("loc_name");
    const layer: MapLayer.T = {
      ...base,
      source: {
        ...base.source,
        sourceColumns: [base.source.queryColumns[0]!, nameColumn],
      },
      popup: { columnIds: "all", action: undefined },
    };
    mockDuckDb(runQueryMock, {
      features: [
        createFeature(
          { type: "Point", coordinates: [...SCHOOL_POSITION] },
          { loc_name: "PS 11", shape: "POINT (0 0)", unlisted: "x" },
        ),
      ],
    });

    const snapshot = await compileTestSnapshot(compileMapSnapshot, [layer]);

    expect(getSentSql(runQueryMock).join("\n")).toContain("loc_name");
    expect(getFeatures(snapshot)[0]!.properties).toEqual({
      loc_name: "PS 11",
    });
  });

  it("never publishes a places layer's place_id", async () => {
    const base = createSchoolLayer({ mode: "exact" });
    const placesDatasetId = base.source.dataSource!.id as Dataset.Id;
    const placeIdColumn = createTextQueryColumn("place_id", placesDatasetId);
    const layer: MapLayer.T = {
      ...base,
      source: {
        ...base.source,
        queryColumns: [...base.source.queryColumns, placeIdColumn],
      },
      popup: { columnIds: "all", action: undefined },
    };
    mockDuckDb(runQueryMock, {
      rows: [{ ...SCHOOL_ROW, place_id: "place-1" }],
    });

    const snapshot = await compileTestSnapshot(compileMapSnapshot, [layer], {
      placesDatasetIds: new Set([placesDatasetId]),
    });

    expect(getFeatures(snapshot)[0]!.properties).toEqual({
      school_name: "PS 11",
    });
  });
});
