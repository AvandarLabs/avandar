import { beforeEach, describe, expect, it, vi } from "vitest";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import {
  createFeature,
  createGeometryLayer,
  createPointAuditResult,
  createQueryResult,
  createSchoolLayer,
  getDistanceMeters,
  SCHOOL_POSITION,
} from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot.fixtures";
import { MapSnapshotJson } from "@/clients/maps/MapSnapshot/MapSnapshotJson/MapSnapshotJson";
import { UNIT_SQUARE } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import {
  compileTestSnapshot,
  getFeatures,
  getFirstPoint,
  getSaltedPosition,
  getSentSql,
  JITTER,
  MAP_SALT,
  mockDuckDb,
  OTHER_MAP_SALT,
  SCHOOL_ROW,
} from "./compileMapSnapshot.testHelpers";

const { runQueryMock } = vi.hoisted(() => {
  return { runQueryMock: vi.fn() };
});

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runQueryMock } };
});

const { compileMapSnapshot } =
  await import("@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot");

describe("compileMapSnapshot queries", () => {
  beforeEach(() => {
    runQueryMock.mockReset();
  });

  it("publishes a spatially filtered layer through its filter layer, even a hidden one", async () => {
    const filterLayer = createGeometryLayer({
      family: "polygon",
      sensitivity: { mode: "exact" },
    });
    const schools: MapLayer.T = {
      ...createGeometryLayer({
        family: "point",
        sensitivity: { mode: "exact" },
      }),
      spatialFilter: { layerId: filterLayer.id },
    };
    const keptFeature = createFeature({
      type: "Point",
      coordinates: [...SCHOOL_POSITION],
    });
    mockDuckDb(runQueryMock, { features: [keptFeature] });

    const snapshot = await compileTestSnapshot(compileMapSnapshot, [
      { ...filterLayer, isVisible: false },
      schools,
    ]);

    expect(getSentSql(runQueryMock)).toHaveLength(1);
    expect(getSentSql(runQueryMock)[0]).toContain("kept_features AS (");
    expect(
      snapshot.layers.map((layer) => {
        return layer.layerId;
      }),
    ).toEqual([schools.id]);
    expect(getFeatures(snapshot)).toHaveLength(1);
  });

  it("applies the map's saved area of interest", async () => {
    mockDuckDb(runQueryMock, { rows: [SCHOOL_ROW] });

    await compileTestSnapshot(
      compileMapSnapshot,
      [createSchoolLayer({ mode: "exact" })],
      { aoi: UNIT_SQUARE },
    );

    expect(getSentSql(runQueryMock).join("\n")).toContain("ST_Intersects");
  });

  it("does not query or publish a hidden layer", async () => {
    mockDuckDb(runQueryMock, { rows: [SCHOOL_ROW] });

    const snapshot = await compileTestSnapshot(compileMapSnapshot, [
      { ...createSchoolLayer({ mode: "exact" }), isVisible: false },
    ]);

    expect(runQueryMock).not.toHaveBeenCalled();
    expect(snapshot.layers).toEqual([]);
  });

  it("skips a visible layer that draws nothing because it has no source", async () => {
    const snapshot = await compileTestSnapshot(compileMapSnapshot, [
      MapLayer.makeEmpty("Draft"),
    ]);

    expect(runQueryMock).not.toHaveBeenCalled();
    expect(snapshot.layers).toEqual([]);
  });

  it("carries a DuckDB-aggregated layer's aggregation", async () => {
    runQueryMock.mockImplementation(async ({ rawSql }: { rawSql: string }) => {
      if (rawSql.includes("source_row_count")) {
        return createPointAuditResult(12_000);
      }
      if (rawSql.includes("point_aggregate_cell_count")) {
        return createQueryResult([{ point_aggregate_cell_count: 1 }]);
      }
      return createQueryResult([{ ...SCHOOL_ROW, point_count: 12_000 }]);
    });

    const snapshot = await compileTestSnapshot(compileMapSnapshot, [
      createSchoolLayer({ mode: "exact" }),
    ]);

    expect(snapshot.layers[0]!.aggregation).toMatchObject({
      aggregatedRowCount: 12_000,
    });
  });

  it("strips layer sources from the published config", async () => {
    mockDuckDb(runQueryMock, { rows: [SCHOOL_ROW] });

    const snapshot = await compileTestSnapshot(compileMapSnapshot, [
      createSchoolLayer({ mode: "exact" }),
    ]);

    expect(snapshot.config.layers[0]!.source.dataSource).toBeUndefined();
  });
});

describe("compileMapSnapshot displacement salt", () => {
  beforeEach(() => {
    runQueryMock.mockReset();
  });

  it("keys a displaced lat/lng layer with the map's salt, so the public seed cannot reverse it", async () => {
    mockDuckDb(runQueryMock, { rows: [SCHOOL_ROW] });
    const layer = createSchoolLayer(JITTER);

    const point = getFirstPoint(
      await compileTestSnapshot(compileMapSnapshot, [layer]),
    );

    expect(point).toEqual(
      getSaltedPosition({ layerId: layer.id, salt: MAP_SALT }),
    );
    expect(point).not.toEqual(
      getSaltedPosition({ layerId: layer.id, salt: "" }),
    );
  });

  it("keys a displaced geometry layer with the map's salt, so the public seed cannot reverse it", async () => {
    mockDuckDb(runQueryMock, {
      features: [
        createFeature({ type: "Point", coordinates: [...SCHOOL_POSITION] }),
      ],
    });
    const layer = createGeometryLayer({ family: "point", sensitivity: JITTER });

    const point = getFirstPoint(
      await compileTestSnapshot(compileMapSnapshot, [layer]),
    );

    expect(point).toEqual(
      getSaltedPosition({ layerId: layer.id, salt: MAP_SALT }),
    );
    expect(point).not.toEqual(
      getSaltedPosition({ layerId: layer.id, salt: "" }),
    );
  });

  it("publishes the same points for the same salt and different points for another", async () => {
    mockDuckDb(runQueryMock, { rows: [SCHOOL_ROW] });
    const layer = createSchoolLayer(JITTER);

    const first = getFirstPoint(
      await compileTestSnapshot(compileMapSnapshot, [layer]),
    );
    const again = getFirstPoint(
      await compileTestSnapshot(compileMapSnapshot, [layer]),
    );
    const otherMap = getFirstPoint(
      await compileTestSnapshot(compileMapSnapshot, [layer], {
        jitterSalt: OTHER_MAP_SALT,
      }),
    );

    expect(again).toEqual(first);
    expect(otherMap).not.toEqual(first);
    expect(getDistanceMeters(SCHOOL_POSITION, otherMap)).toBeLessThanOrEqual(
      JITTER.radiusMeters + 1,
    );
  });

  it("never writes the salt into the published snapshot", async () => {
    mockDuckDb(runQueryMock, { rows: [SCHOOL_ROW] });

    const snapshot = await compileTestSnapshot(compileMapSnapshot, [
      createSchoolLayer(JITTER),
    ]);

    expect(MapSnapshotJson.toJson(snapshot)).not.toContain(MAP_SALT);
  });
});

describe("compileMapSnapshot public config", () => {
  beforeEach(() => {
    runQueryMock.mockReset();
  });

  it("keeps only the layers it published", async () => {
    const filterLayer = createGeometryLayer({
      family: "polygon",
      sensitivity: { mode: "exact" },
    });
    const schools: MapLayer.T = {
      ...createGeometryLayer({
        family: "point",
        sensitivity: { mode: "exact" },
      }),
      spatialFilter: { layerId: filterLayer.id },
    };
    mockDuckDb(runQueryMock, {
      features: [
        createFeature({ type: "Point", coordinates: [...SCHOOL_POSITION] }),
      ],
    });

    const snapshot = await compileTestSnapshot(compileMapSnapshot, [
      { ...filterLayer, isVisible: false },
      schools,
      MapLayer.makeEmpty("Draft"),
    ]);

    expect(
      snapshot.config.layers.map((layer) => {
        return layer.id;
      }),
    ).toEqual([schools.id]);
  });

  it("publishes query columns without their dataset column metadata", async () => {
    mockDuckDb(runQueryMock, { rows: [SCHOOL_ROW] });
    const layer = createSchoolLayer({ mode: "exact" });
    const nameColumn = layer.source.queryColumns.at(-1)!;
    const baseColumn = nameColumn.baseColumn;
    if (baseColumn.__type !== "DatasetColumn") {
      throw new Error("The school fixture reads a dataset column");
    }

    const snapshot = await compileTestSnapshot(compileMapSnapshot, [layer]);
    const publishedJson = MapSnapshotJson.toJson(snapshot);

    [
      baseColumn.datasetId,
      baseColumn.workspaceId,
      baseColumn.id,
      "originalName",
      "description",
      "datasetId",
      "workspaceId",
    ].forEach((secret) => {
      expect(publishedJson).not.toContain(secret);
    });
  });

  it("keeps every name the renderer resolves through query columns", async () => {
    mockDuckDb(runQueryMock, { rows: [SCHOOL_ROW] });
    const layer = createSchoolLayer({ mode: "exact" });

    const snapshot = await compileTestSnapshot(compileMapSnapshot, [layer]);
    const publicLayer = MapSnapshotJson.fromJson(
      MapSnapshotJson.toJson(snapshot),
    ).config.layers[0]!;

    expect(
      publicLayer.source.queryColumns.map((column) => {
        return column.id;
      }),
    ).toEqual(
      layer.source.queryColumns.map((column) => {
        return column.id;
      }),
    );
    expect(MapLayer.toPopupColumnNames(publicLayer)).toEqual(
      MapLayer.toPopupColumnNames(layer),
    );
    expect(MapLayer.toGeoBinding(publicLayer)).toEqual(
      MapLayer.toGeoBinding(layer),
    );
  });

  it("publishes a displaced layer's mode but not its radius", async () => {
    mockDuckDb(runQueryMock, { rows: [SCHOOL_ROW] });

    const snapshot = await compileTestSnapshot(compileMapSnapshot, [
      createSchoolLayer(JITTER),
    ]);

    expect(snapshot.config.layers[0]!.sensitivity).toEqual({
      mode: "jitter",
      radiusMeters: 0,
    });
  });
});
