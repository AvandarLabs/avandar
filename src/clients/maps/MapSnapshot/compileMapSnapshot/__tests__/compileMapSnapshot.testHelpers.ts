import { uuid } from "$/lib/uuid";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import {
  createPointAuditResult,
  createQueryResult,
  createSpatialEnvelopeResult,
  SCHOOL_POSITION,
} from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot.fixtures";
import { MapSnapshotJson } from "@/clients/maps/MapSnapshot/MapSnapshotJson/MapSnapshotJson";
import { buildJitterSeed } from "@/views/GisApp/layers/buildJitterSeed/buildJitterSeed";
import { jitterCoordinate } from "@/views/GisApp/layers/jitterCoordinate/jitterCoordinate";
import {
  createGridBinLayer,
  createQueryableLayer,
} from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";
import type { compileMapSnapshot } from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot";
import type { MapSnapshot } from "@/clients/maps/MapSnapshot/MapSnapshot.types";
import type { Mock } from "vitest";

/** Shared test map identifier. */
export const MAP_ID = "00000000-0000-4000-8000-0000000000f5" as AvaMap.Id;

/** Primary jitter salt for displacement snapshot tests. */
export const MAP_SALT = "8f14e45f-ceea-467a-9575-1a1c0c1e7f3b";

/** Alternate jitter salt for cross-map salt isolation tests. */
export const OTHER_MAP_SALT = "0c5d1f2a-7b3e-4c69-9d8a-2f6e4b1a3c57";

/** Standard jitter sensitivity policy used across snapshot tests. */
export const JITTER = {
  /** Mode used by the compile map snapshot test assertions. */
  mode: "jitter",
  /** Radius meters used by the compile map snapshot test assertions. */
  radiusMeters: 500,
} as const;

/** Standard aggregate-only sensitivity policy used across snapshot tests. */
export const AGGREGATE_ONLY = {
  /** Mode used by the compile map snapshot test assertions. */
  mode: "aggregateOnly",
  /** Min cell count used by the compile map snapshot test assertions. */
  minCellCount: 5,
  /** Min geo level used by the compile map snapshot test assertions. */
  minGeoLevel: "admin2",
} as const;

/** Sample lat/lng school row fixture. */
export const SCHOOL_ROW = {
  /** Lat used by the compile map snapshot test assertions. */
  lat: SCHOOL_POSITION[1],
  /** Lon used by the compile map snapshot test assertions. */
  lon: SCHOOL_POSITION[0],
  /** School name used by the compile map snapshot test assertions. */
  school_name: "PS 11",
};

/** Answers every SQL statement the layer query path sends to DuckDB. */
export function mockDuckDb(
  runQueryMock: Mock,
  options: Readonly<{
    rows?: readonly UnknownRow[];
    features?: readonly GeoJSON.Feature[];
  }>,
): void {
  runQueryMock.mockImplementation(async ({ rawSql }: { rawSql: string }) => {
    if (rawSql.includes("source_row_count")) {
      return createPointAuditResult(options.rows?.length ?? 0);
    }
    if (rawSql.includes("__avandar_feature_collection")) {
      return createSpatialEnvelopeResult(options.features ?? []);
    }
    return createQueryResult(options.rows ?? []);
  });
}

/** Returns every SQL statement recorded by `runQueryMock`. */
export function getSentSql(runQueryMock: Mock): string[] {
  return runQueryMock.mock.calls.map(([params]) => {
    return (params as { rawSql: string }).rawSql;
  });
}

/** Compiles layers into a MapSnapshot using shared test defaults. */
export async function compileTestSnapshot(
  compileFn: typeof compileMapSnapshot,
  layers: readonly MapLayer.T[],
  options: Readonly<{
    placesDatasetIds?: ReadonlySet<Dataset.Id>;
    aoi?: AvaMapConfig.AoiPolygon;
    jitterSalt?: string;
  }> = {},
): Promise<MapSnapshot> {
  const mapConfig = layers.reduce(
    (config, layer) => {
      return AvaMapConfig.withLayerAdded({ config, layer });
    },
    { ...AvaMapConfig.makeEmpty(), aoi: options.aoi },
  );
  return await compileFn({
    mapId: MAP_ID,
    mapName: "Coverage risk",
    mapConfig,
    queryContext: {
      workspaceId: uuid<Workspace.Id>(),
      zoomBand: 0,
      simplificationReferenceLatitude: 0,
      datasets: [],
      datasetColumns: [],
      jitterSalt: options.jitterSalt ?? MAP_SALT,
    },
    placesDatasetIds: options.placesDatasetIds ?? new Set(),
  });
}

/** Publishes `layer` and reads it back from the file the public page loads. */
export async function publishAndRead(
  compileFn: typeof compileMapSnapshot,
  layer: MapLayer.T,
): Promise<{ fileText: string; stored: MapSnapshot }> {
  const fileText = MapSnapshotJson.toJson(
    await compileTestSnapshot(compileFn, [layer]),
  );
  return { fileText, stored: MapSnapshotJson.fromJson(fileText) };
}

/** Reads the color a snapshot stores for its first layer, a circle layer. */
export function getStoredColor(snapshot: MapSnapshot): MapLayer.Color {
  const { symbology } = snapshot.config.layers[0]!;
  if (symbology.type !== "circle") {
    throw new Error("Expected the published layer to draw circles");
  }
  return symbology.color;
}

/** Reads features of the indexed layer from a compiled snapshot. */
export function getFeatures(
  snapshot: MapSnapshot,
  layerIndex = 0,
): readonly GeoJSON.Feature[] {
  return snapshot.layers[layerIndex]?.featureCollection.features ?? [];
}

/** Extracts the coordinates of the first Point feature in a snapshot. */
export function getFirstPoint(snapshot: MapSnapshot): GeoJSON.Position {
  const geometry = getFeatures(snapshot)[0]?.geometry;
  if (geometry?.type !== "Point") {
    throw new Error("Expected the first published feature to be a point");
  }
  return geometry.coordinates;
}

/** Creates an aggregate-only grid-bin layer backed by lat/lng points. */
export function createGridBinOfPoints(): MapLayer.T {
  const points = createQueryableLayer();
  return MapLayer.withSensitivity(
    createGridBinLayer(points, {
      type: "latLngColumns",
      latitude: points.source.queryColumns[0]!.id,
      longitude: points.source.queryColumns[1]!.id,
    }),
    AGGREGATE_ONLY,
  );
}

/** Computes the displaced position the map's salt gives the school position. */
export function getSaltedPosition(
  options: Readonly<{ layerId: MapLayer.Id; salt: string }>,
): GeoJSON.Position {
  const displaced = jitterCoordinate({
    longitude: SCHOOL_POSITION[0],
    latitude: SCHOOL_POSITION[1],
    radiusMeters: JITTER.radiusMeters,
    salt: options.salt,
    seed: buildJitterSeed({
      layerId: options.layerId,
      longitude: SCHOOL_POSITION[0],
      latitude: SCHOOL_POSITION[1],
      radiusMeters: JITTER.radiusMeters,
    }),
  });
  return [displaced.longitude, displaced.latitude];
}
