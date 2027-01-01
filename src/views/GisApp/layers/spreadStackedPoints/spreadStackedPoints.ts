/**
 * The zoom at which neighboring fanned-out marks sit one spacing apart: city
 * zoom, where streets and blocks read. Zoomed in they spread wider; zoomed
 * out they draw back together over the true point.
 */
export const SPREAD_REFERENCE_ZOOM = 14;

/** Pixels kept between the edges of two neighboring fanned-out marks. */
export const SPREAD_GAP_PX = 2;

/** MapLibre's world width, in pixels, at zoom 0. */
const WORLD_SIZE_PX_AT_ZOOM_ZERO = 512;

/** Degrees of longitude one pixel spans at {@link SPREAD_REFERENCE_ZOOM}. */
const DEGREES_PER_PIXEL =
  360 / (WORLD_SIZE_PX_AT_ZOOM_ZERO * 2 ** SPREAD_REFERENCE_ZOOM);

type PixelOffset = { xPx: number; yPx: number };

type LngLat = [longitude: number, latitude: number];

type StackedGroup = { position: LngLat; featureIndexes: number[] };

/**
 * A point's longitude and latitude, or `undefined` for a non-point feature
 * and for a point without both, such as an empty point.
 */
function _getLngLat(feature: GeoJSON.Feature): LngLat | undefined {
  if (feature.geometry.type !== "Point") {
    return undefined;
  }
  const [longitude, latitude] = feature.geometry.coordinates;
  return Number.isFinite(longitude) && Number.isFinite(latitude)
    ? [longitude!, latitude!]
    : undefined;
}

/**
 * Point features grouped by exact longitude and latitude, whatever their
 * altitude, keeping only groups of two or more. Each group lists its features
 * in collection order.
 */
function _getStackedGroups(
  features: readonly GeoJSON.Feature[],
): StackedGroup[] {
  const groupsByPosition = new Map<string, StackedGroup>();
  features.forEach((feature, featureIndex) => {
    const position = _getLngLat(feature);
    if (!position) {
      return;
    }
    const positionKey = position.join(",");
    const group = groupsByPosition.get(positionKey);
    if (group) {
      group.featureIndexes.push(featureIndex);
      return;
    }
    groupsByPosition.set(positionKey, {
      position,
      featureIndexes: [featureIndex],
    });
  });
  return Array.from(groupsByPosition.values()).filter((group) => {
    return group.featureIndexes.length > 1;
  });
}

/**
 * Offsets for `slotCount` marks on an Archimedean spiral around the true
 * point. The first slot sits one spacing east of it, each next slot one
 * spacing further along the curve, and each turn one spacing outside the
 * last, which keeps neighboring slots apart and makes a bigger group a wider
 * spiral.
 */
function _getSpiralOffsetsPx(
  options: Readonly<{ slotCount: number; spacingPx: number }>,
): PixelOffset[] {
  const { slotCount, spacingPx } = options;
  const radiusGrowthPerRadian = spacingPx / (2 * Math.PI);
  const offsets: PixelOffset[] = [];
  let angleRadians = 0;
  for (let slotIndex = 0; slotIndex < slotCount; slotIndex += 1) {
    const radiusPx = spacingPx + radiusGrowthPerRadian * angleRadians;
    offsets.push({
      xPx: radiusPx * Math.cos(angleRadians),
      yPx: radiusPx * Math.sin(angleRadians),
    });
    angleRadians += 2 * Math.asin(spacingPx / (2 * radiusPx));
  }
  return offsets;
}

/** `position` moved by a pixel offset measured at the reference zoom. */
function _offsetPosition(
  options: Readonly<{ position: LngLat; offsetPx: PixelOffset }>,
): LngLat {
  const [longitude, latitude] = options.position;
  const latitudeScale = Math.cos((latitude * Math.PI) / 180);
  return [
    longitude + options.offsetPx.xPx * DEGREES_PER_PIXEL,
    latitude + options.offsetPx.yPx * DEGREES_PER_PIXEL * latitudeScale,
  ];
}

/** Each stacked feature's drawn position, keyed by its collection index. */
function _getSpreadPositions(
  options: Readonly<{ groups: readonly StackedGroup[]; spacingPx: number }>,
): Map<number, LngLat> {
  const spreadPositions = new Map<number, LngLat>();
  options.groups.forEach((group) => {
    const offsets = _getSpiralOffsetsPx({
      slotCount: group.featureIndexes.length,
      spacingPx: options.spacingPx,
    });
    group.featureIndexes.forEach((featureIndex, slotIndex) => {
      const offsetPx = offsets[slotIndex];
      if (offsetPx) {
        spreadPositions.set(
          featureIndex,
          _offsetPosition({ position: group.position, offsetPx }),
        );
      }
    });
  });
  return spreadPositions;
}

/**
 * Fans out point features that share one exact position into a spiral
 * around it, so each one can be seen and clicked. Rows take slots in
 * collection order, so a row keeps its slot from one render to the next.
 *
 * Only drawn positions change. Each moved feature is a copy with the same
 * `id` and the same `properties` object, so popups and the feature
 * inspector still show the row's stored values. Lone points and non-point
 * features are returned as they are, and the collection itself comes back
 * unchanged when no two points share a position.
 *
 * @param options.featureCollection Features already placed by the layer's
 * sensitivity policy.
 * @param options.symbolRadiusPx The radius of one drawn mark, in pixels.
 * @returns The collection with stacked points fanned out.
 */
export function spreadStackedPoints(
  options: Readonly<{
    featureCollection: GeoJSON.FeatureCollection;
    symbolRadiusPx: number;
  }>,
): GeoJSON.FeatureCollection {
  const { featureCollection } = options;
  const groups = _getStackedGroups(featureCollection.features);
  if (groups.length === 0) {
    return featureCollection;
  }
  const spreadPositions = _getSpreadPositions({
    groups,
    spacingPx: 2 * options.symbolRadiusPx + SPREAD_GAP_PX,
  });
  return {
    ...featureCollection,
    features: featureCollection.features.map(
      (feature, featureIndex): GeoJSON.Feature => {
        const position = spreadPositions.get(featureIndex);
        if (position === undefined || feature.geometry.type !== "Point") {
          return feature;
        }
        const altitude = feature.geometry.coordinates.slice(2);
        return {
          ...feature,
          geometry: { type: "Point", coordinates: [...position, ...altitude] },
        };
      },
    ),
  };
}
