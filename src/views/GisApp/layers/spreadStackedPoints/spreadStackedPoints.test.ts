import { describe, expect, it } from "vitest";
import {
  SPREAD_GAP_PX,
  SPREAD_REFERENCE_ZOOM,
  spreadStackedPoints,
} from "@/views/GisApp/layers/spreadStackedPoints/spreadStackedPoints";

const SYMBOL_RADIUS_PX = 6;
const SPACING_PX = 2 * SYMBOL_RADIUS_PX + SPREAD_GAP_PX;

/** Degrees of longitude one pixel spans at the reference zoom. */
const DEGREES_PER_PIXEL = 360 / (512 * 2 ** SPREAD_REFERENCE_ZOOM);

/** The Empire State Building, a public landmark. */
const LANDMARK: GeoJSON.Position = [-73.9857, 40.7484];

/** Hallgrimskirkja in Reykjavik, a public landmark far from the equator. */
const NORTHERN_LANDMARK: GeoJSON.Position = [-21.9266, 64.1417];

type PixelOffset = { xPx: number; yPx: number };

function _makePoint(
  options: Readonly<{ featureId: number; position: GeoJSON.Position }>,
): GeoJSON.Feature {
  return {
    type: "Feature",
    id: options.featureId,
    geometry: { type: "Point", coordinates: [...options.position] },
    properties: { case_id: `case-${options.featureId}` },
  };
}

function _makeStack(
  options: Readonly<{ count: number; position: GeoJSON.Position }>,
): GeoJSON.Feature[] {
  return Array.from({ length: options.count }, (_, featureId) => {
    return _makePoint({ featureId, position: options.position });
  });
}

function _makeCollection(
  features: GeoJSON.Feature[],
): GeoJSON.FeatureCollection {
  return { type: "FeatureCollection", features };
}

function _getPosition(feature: GeoJSON.Feature | undefined): GeoJSON.Position {
  if (feature?.geometry.type !== "Point") {
    throw new Error("Expected a point feature");
  }
  return feature.geometry.coordinates;
}

/** The on-screen offset, in pixels at the reference zoom, of `position`. */
function _toOffsetPx(
  options: Readonly<{ center: GeoJSON.Position; position: GeoJSON.Position }>,
): PixelOffset {
  const { center, position } = options;
  const latitudeScale = Math.cos((center[1]! * Math.PI) / 180);
  return {
    xPx: (position[0]! - center[0]!) / DEGREES_PER_PIXEL,
    yPx: (position[1]! - center[1]!) / (DEGREES_PER_PIXEL * latitudeScale),
  };
}

function _getOffsetsPx(
  options: Readonly<{
    collection: GeoJSON.FeatureCollection;
    center: GeoJSON.Position;
  }>,
): PixelOffset[] {
  return options.collection.features.map((feature) => {
    return _toOffsetPx({
      center: options.center,
      position: _getPosition(feature),
    });
  });
}

function _getDistancePx(offset: PixelOffset): number {
  return Math.hypot(offset.xPx, offset.yPx);
}

function _getClosestPairPx(offsets: readonly PixelOffset[]): number {
  const pairDistances = offsets.flatMap((offset, offsetIndex) => {
    return offsets.slice(offsetIndex + 1).map((other) => {
      return Math.hypot(other.xPx - offset.xPx, other.yPx - offset.yPx);
    });
  });
  return Math.min(...pairDistances);
}

describe("spreadStackedPoints", () => {
  it("returns the collection itself when no two points share a position", () => {
    const collection = _makeCollection([
      _makePoint({ featureId: 0, position: LANDMARK }),
      _makePoint({ featureId: 1, position: NORTHERN_LANDMARK }),
    ]);

    expect(
      spreadStackedPoints({
        featureCollection: collection,
        symbolRadiusPx: SYMBOL_RADIUS_PX,
      }),
    ).toBe(collection);
  });

  it("leaves a lone point and a polygon untouched while it fans out a stack", () => {
    const lonePoint = _makePoint({ featureId: 2, position: NORTHERN_LANDMARK });
    const polygon: GeoJSON.Feature = {
      type: "Feature",
      id: 3,
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 0],
          ],
        ],
      },
      properties: {},
    };
    const spread = spreadStackedPoints({
      featureCollection: _makeCollection([
        ..._makeStack({ count: 2, position: LANDMARK }),
        lonePoint,
        polygon,
      ]),
      symbolRadiusPx: SYMBOL_RADIUS_PX,
    });

    expect(spread.features[2]).toBe(lonePoint);
    expect(spread.features[3]).toBe(polygon);
  });

  it("moves a pair apart: the first row one spacing east, the second further along the spiral", () => {
    const spread = spreadStackedPoints({
      featureCollection: _makeCollection(
        _makeStack({ count: 2, position: LANDMARK }),
      ),
      symbolRadiusPx: SYMBOL_RADIUS_PX,
    });
    const [firstOffset, secondOffset] = _getOffsetsPx({
      collection: spread,
      center: LANDMARK,
    });

    expect(firstOffset!.xPx).toBeCloseTo(SPACING_PX, 6);
    expect(firstOffset!.yPx).toBeCloseTo(0, 6);
    expect(_getDistancePx(secondOffset!)).toBeCloseTo(SPACING_PX * (7 / 6), 6);
    expect(Math.atan2(secondOffset!.yPx, secondOffset!.xPx)).toBeCloseTo(
      Math.PI / 3,
      6,
    );
    expect(_getClosestPairPx([firstOffset!, secondOffset!])).toBeGreaterThan(
      2 * SYMBOL_RADIUS_PX,
    );
  });

  it("keeps on-screen distances the same far from the equator", () => {
    const spread = spreadStackedPoints({
      featureCollection: _makeCollection(
        _makeStack({ count: 2, position: NORTHERN_LANDMARK }),
      ),
      symbolRadiusPx: SYMBOL_RADIUS_PX,
    });
    const [, secondOffset] = _getOffsetsPx({
      collection: spread,
      center: NORTHERN_LANDMARK,
    });

    expect(_getDistancePx(secondOffset!)).toBeCloseTo(SPACING_PX * (7 / 6), 6);
    expect(Math.atan2(secondOffset!.yPx, secondOffset!.xPx)).toBeCloseTo(
      Math.PI / 3,
      6,
    );
  });

  it("keeps all 69 points of a stack apart, between one spacing and spacing times the square root of 69 from the true point", () => {
    const spread = spreadStackedPoints({
      featureCollection: _makeCollection(
        _makeStack({ count: 69, position: LANDMARK }),
      ),
      symbolRadiusPx: SYMBOL_RADIUS_PX,
    });
    const offsets = _getOffsetsPx({ collection: spread, center: LANDMARK });
    const distancesPx = offsets.map(_getDistancePx);

    expect(Math.min(...distancesPx)).toBeGreaterThanOrEqual(SPACING_PX - 1e-6);
    expect(Math.max(...distancesPx)).toBeLessThanOrEqual(
      SPACING_PX * Math.sqrt(69),
    );
    expect(_getClosestPairPx(offsets)).toBeGreaterThanOrEqual(
      2 * SYMBOL_RADIUS_PX,
    );
  });

  it("spreads a bigger stack wider", () => {
    const farthestPx = [2, 69].map((count) => {
      const spread = spreadStackedPoints({
        featureCollection: _makeCollection(
          _makeStack({ count, position: LANDMARK }),
        ),
        symbolRadiusPx: SYMBOL_RADIUS_PX,
      });
      return Math.max(
        ..._getOffsetsPx({ collection: spread, center: LANDMARK }).map(
          _getDistancePx,
        ),
      );
    });

    expect(farthestPx[1]!).toBeGreaterThan(3 * farthestPx[0]!);
  });

  it("places the same rows in the same spots on every call", () => {
    const collection = _makeCollection(
      _makeStack({ count: 69, position: LANDMARK }),
    );
    const options = {
      featureCollection: collection,
      symbolRadiusPx: SYMBOL_RADIUS_PX,
    };

    expect(spreadStackedPoints(options)).toEqual(spreadStackedPoints(options));
  });

  it("keeps a stack's spots when another stack is added elsewhere", () => {
    const stack = _makeStack({ count: 3, position: LANDMARK });
    const alone = spreadStackedPoints({
      featureCollection: _makeCollection(stack),
      symbolRadiusPx: SYMBOL_RADIUS_PX,
    });
    const together = spreadStackedPoints({
      featureCollection: _makeCollection([
        ...stack,
        ..._makeStack({ count: 4, position: NORTHERN_LANDMARK }),
      ]),
      symbolRadiusPx: SYMBOL_RADIUS_PX,
    });

    expect(together.features.slice(0, 3)).toEqual(alone.features);
  });

  it("gives the first slot to whichever row comes first", () => {
    const [firstRow, secondRow] = _makeStack({ count: 2, position: LANDMARK });
    const reordered = spreadStackedPoints({
      featureCollection: _makeCollection([secondRow!, firstRow!]),
      symbolRadiusPx: SYMBOL_RADIUS_PX,
    });
    const leadingOffset = _toOffsetPx({
      center: LANDMARK,
      position: _getPosition(reordered.features[0]),
    });

    expect(reordered.features[0]?.id).toBe(secondRow!.id);
    expect(leadingOffset.xPx).toBeCloseTo(SPACING_PX, 6);
    expect(leadingOffset.yPx).toBeCloseTo(0, 6);
  });

  it("never treats points without coordinates as a stack", () => {
    const collection = _makeCollection([
      _makePoint({ featureId: 0, position: [] }),
      _makePoint({ featureId: 1, position: [] }),
    ]);

    expect(
      spreadStackedPoints({
        featureCollection: collection,
        symbolRadiusPx: SYMBOL_RADIUS_PX,
      }),
    ).toBe(collection);
  });

  it("stacks points that differ only in altitude and keeps each altitude", () => {
    const spread = spreadStackedPoints({
      featureCollection: _makeCollection([
        _makePoint({ featureId: 0, position: [...LANDMARK, 10] }),
        _makePoint({ featureId: 1, position: [...LANDMARK, 380] }),
      ]),
      symbolRadiusPx: SYMBOL_RADIUS_PX,
    });
    const positions = spread.features.map(_getPosition);

    expect(positions[0]![0]).not.toBe(LANDMARK[0]);
    expect(positions[0]!.slice(0, 2)).not.toEqual(positions[1]!.slice(0, 2));
    expect(
      positions.map((position) => {
        return position[2];
      }),
    ).toEqual([10, 380]);
  });

  it("never modifies the collection it is given", () => {
    const inputFeatures = _makeCollection([
      ..._makeStack({ count: 3, position: LANDMARK }),
      _makePoint({ featureId: 3, position: NORTHERN_LANDMARK }),
    ]);
    const beforeDraw = structuredClone(inputFeatures);

    spreadStackedPoints({
      featureCollection: inputFeatures,
      symbolRadiusPx: SYMBOL_RADIUS_PX,
    });

    expect(inputFeatures).toEqual(beforeDraw);
  });

  it("keeps each moved point's id and properties, so clicks report the row's stored values", () => {
    const stack = _makeStack({ count: 3, position: LANDMARK });
    const spread = spreadStackedPoints({
      featureCollection: _makeCollection(stack),
      symbolRadiusPx: SYMBOL_RADIUS_PX,
    });

    spread.features.forEach((feature, featureIndex) => {
      expect(feature.id).toBe(stack[featureIndex]!.id);
      expect(feature.properties).toBe(stack[featureIndex]!.properties);
    });
  });
});
