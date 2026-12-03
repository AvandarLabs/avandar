import { describe, expect, it } from "vitest";
import { buildJitterSeed } from "@/views/GisApp/layers/buildJitterSeed/buildJitterSeed";
import { jitterCoordinate } from "@/views/GisApp/layers/jitterCoordinate/jitterCoordinate";
import { makeFeatureCollectionFromRows } from "@/views/GisApp/layers/makeFeatureCollectionFromRows/makeFeatureCollectionFromRows";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";

const binding: MapLayer.GeoBindingColumnNames = {
  type: "latLngColumns",
  latitudeColumnName: "lat",
  longitudeColumnName: "lon",
};
const MAP_SALT = "8f14e45f-ceea-467a-9575-1a1c0c1e7f3b";

function _getFirstPointCoordinates(
  featureCollection: GeoJSON.FeatureCollection,
): GeoJSON.Position {
  const geometry = featureCollection.features[0]?.geometry;
  if (!geometry || geometry.type !== "Point") {
    throw new Error("Expected first feature to be a Point");
  }
  return geometry.coordinates;
}

describe("makeFeatureCollectionFromRows sensitivity", () => {
  it("displaces points when the layer is jittered", () => {
    const jittered = makeFeatureCollectionFromRows({
      rows: [{ lat: -4.44, lon: 15.27 }],
      binding,
      propertyColumnNames: "all",
      sensitivity: { mode: "jitter", radiusMeters: 500 },
      layerId: "layer-1",
      jitterSalt: MAP_SALT,
    });
    const [longitude, latitude] = _getFirstPointCoordinates(
      jittered.featureCollection,
    );
    expect(longitude).not.toBe(15.27);
    expect(latitude).not.toBe(-4.44);
  });

  it("keys each displaced point with the map's salt", () => {
    const makeJitteredPosition = (jitterSalt: string): GeoJSON.Position => {
      const result = makeFeatureCollectionFromRows({
        rows: [{ lat: -4.44, lon: 15.27 }],
        binding,
        propertyColumnNames: "all",
        sensitivity: { mode: "jitter", radiusMeters: 500 },
        layerId: "layer-1",
        jitterSalt,
      });
      return _getFirstPointCoordinates(result.featureCollection);
    };
    const expected = jitterCoordinate({
      longitude: 15.27,
      latitude: -4.44,
      radiusMeters: 500,
      salt: MAP_SALT,
      seed: buildJitterSeed({
        layerId: "layer-1",
        longitude: 15.27,
        latitude: -4.44,
        radiusMeters: 500,
      }),
    });
    const unsalted = jitterCoordinate({
      longitude: 15.27,
      latitude: -4.44,
      radiusMeters: 500,
      salt: "",
      seed: buildJitterSeed({
        layerId: "layer-1",
        longitude: 15.27,
        latitude: -4.44,
        radiusMeters: 500,
      }),
    });

    expect(makeJitteredPosition(MAP_SALT)).toEqual([
      expected.longitude,
      expected.latitude,
    ]);
    expect(makeJitteredPosition(MAP_SALT)).not.toEqual([
      unsalted.longitude,
      unsalted.latitude,
    ]);
    expect(makeJitteredPosition("another-map-salt")).not.toEqual(
      makeJitteredPosition(MAP_SALT),
    );
  });

  it("moves the same point in an unrelated direction at another radius", () => {
    const point = { lat: -4.44, lon: 15.27 };
    const makeOffset = (radiusMeters: number): [number, number] => {
      const result = makeFeatureCollectionFromRows({
        rows: [point],
        binding,
        propertyColumnNames: "all",
        sensitivity: { mode: "jitter", radiusMeters },
        layerId: "layer-1",
        jitterSalt: MAP_SALT,
      });
      const [longitude = 0, latitude = 0] = _getFirstPointCoordinates(
        result.featureCollection,
      );
      return [longitude - point.lon, latitude - point.lat];
    };

    const [smallX, smallY] = makeOffset(500);
    const [largeX, largeY] = makeOffset(1000);

    // Offsets along one shared bearing would let a reader who saw both
    // publishes solve for the exact point, so their cross product must not
    // vanish.
    const crossProduct = smallX * largeY - smallY * largeX;
    const scale = Math.hypot(smallX, smallY) * Math.hypot(largeX, largeY);
    expect(Math.abs(crossProduct) / scale).toBeGreaterThan(1e-3);
  });

  it("displaces the same real point identically whatever its row order", () => {
    const makeJitteredPositions = (
      rows: ReadonlyArray<{ lat: number; lon: number }>,
    ): GeoJSON.Position[] => {
      const result = makeFeatureCollectionFromRows({
        rows: [...rows],
        binding,
        propertyColumnNames: "all",
        sensitivity: { mode: "jitter", radiusMeters: 500 },
        layerId: "layer-1",
        jitterSalt: MAP_SALT,
      });
      return result.featureCollection.features.map((feature) => {
        return (feature.geometry as GeoJSON.Point).coordinates;
      });
    };
    const kinshasa = { lat: -4.44, lon: 15.27 };
    const goma = { lat: -1.68, lon: 29.22 };
    const added = { lat: -2.5, lon: 28.86 };

    const [kinshasaFirst, gomaFirst] = makeJitteredPositions([kinshasa, goma]);
    const [, gomaReordered, kinshasaReordered] = makeJitteredPositions([
      added,
      goma,
      kinshasa,
    ]);

    expect(kinshasaReordered).toEqual(kinshasaFirst);
    expect(gomaReordered).toEqual(gomaFirst);
  });

  it("refuses to build exact points for an aggregate-only layer", () => {
    const caughtError = (() => {
      try {
        makeFeatureCollectionFromRows({
          rows: [{ lat: -4.44, lon: 15.27 }],
          binding,
          propertyColumnNames: "all",
          sensitivity: {
            mode: "aggregateOnly",
            minCellCount: 5,
            minGeoLevel: "admin2",
          },
          layerId: "layer-1",
          jitterSalt: MAP_SALT,
        });
        return undefined;
      } catch (error) {
        return error;
      }
    })();

    expect(caughtError).toMatchObject({ code: "aggregateOnly" });
  });
});
