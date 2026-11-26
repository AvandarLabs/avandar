import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import {
  getStockRawSlot,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  BOUNDED_LOCATION_ITEM,
  LOCAL_MAP_INNER,
  PUBLIC_MAP_INNER,
  createBoundedEdgesFromRect,
  createBoundedNeighbor,
  getBoundedCircleBounds,
  getBoundedSegmentBox,
  getBoundedSlotDiagnostic,
  type BoundedThemeMetrics,
} from "../BoundedLocationDisplacementTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../BoundedLocationDisplacement.schema";

type Point = Readonly<{ cx: number; cy: number }>;

const ORIGINAL_DOT_RADIUS = 5;
const LOCAL_RING_RADIUS = 7;
const PUBLIC_DOT_RADIUS = 8;

function _getLocalDisplacedPoint(
  location: Readonly<Input["locations"][number]>,
): Point {
  return {
    cx: 60 + (location.x + location.offsetX) * 3.2,
    cy: 180 + (location.y + location.offsetY) * 2.2,
  };
}

function _getPublicDisplacedPoint(
  location: Readonly<Input["locations"][number]>,
): Point {
  return {
    cx: 500 + (location.x + location.offsetX) * 3.8,
    cy: 180 + (location.y + location.offsetY) * 2.2,
  };
}

function _getCircleBox(center: Point, radius: number): StockObstacleBox {
  return {
    xMin: center.cx - radius,
    xMax: center.cx + radius,
    yMin: center.cy - radius,
    yMax: center.cy + radius,
  };
}

function _getLocalOtherObstacles(
  input: Readonly<Input>,
  selfIndex: number,
  metrics: Readonly<BoundedThemeMetrics>,
  localPaints: ReadonlyArray<ReturnType<typeof getStockTextPaint>>,
): StockObstacleBox[] {
  return input.locations.flatMap((location, otherIndex) => {
    if (otherIndex === selfIndex) {
      return [];
    }
    const source: Point = {
      cx: 60 + location.x * 3.2,
      cy: 180 + location.y * 2.2,
    };
    const displaced = _getLocalDisplacedPoint(location);
    const otherPaint = localPaints[otherIndex];
    const hasOffset = location.offsetX !== 0 || location.offsetY !== 0;
    return [
      ...(input.showLocalOriginal
        ? [_getCircleBox(source, ORIGINAL_DOT_RADIUS)]
        : []),
      ...(hasOffset
        ? [
            getBoundedSegmentBox({
              x1: source.cx,
              y1: source.cy,
              x2: displaced.cx,
              y2: displaced.cy,
              halfStroke: metrics.vectorStrokeHalf,
            }),
          ]
        : []),
      _getCircleBox(displaced, LOCAL_RING_RADIUS + metrics.ringStrokeHalf),
      ...(otherPaint ? [otherPaint] : []),
    ];
  });
}

function _createBaseLocalIndexSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot[] {
  return input.locations.map((location, index) => {
    const displaced = _getLocalDisplacedPoint(location);
    return getStockRawSlot(theme, {
      item: BOUNDED_LOCATION_ITEM,
      slotId: `locations.${index}.localIndex`,
      fieldPath: ["locations", index],
      text: String(index + 1),
      x: displaced.cx,
      y: displaced.cy + 4,
      width: 350,
      roleName: "data",
    });
  });
}

function _createLocalIndexSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: Readonly<BoundedThemeMetrics>,
): SingleLineTextSlot[] {
  const baseSlots = _createBaseLocalIndexSlots(input, theme);
  const paints = baseSlots.map(getStockTextPaint);
  const localEdges = createBoundedEdgesFromRect(LOCAL_MAP_INNER);
  const diagnostic = getBoundedSlotDiagnostic({
    theme,
    boxNeighbor: createBoundedNeighbor("localMap.frame", "sketch.box"),
    shapeNeighbor: createBoundedNeighbor("localMap.marker", "sketch.shape"),
    motionKinds: ["travel"],
    motionNeighbor: createBoundedNeighbor(
      "localMap.offset",
      "motion.travel.easing",
    ),
  });
  return baseSlots.map((slot, index) => {
    const paint = paints[index];
    const obstacles = _getLocalOtherObstacles(input, index, metrics, paints);
    return {
      ...slot,
      availableBounds: getBoundsClearedOfObstacles({
        bands: paint ? [paint] : [],
        initial: localEdges,
        obstacles,
      }),
      ...diagnostic,
    };
  });
}

function _getPublicSlotDiagnostic(theme: ResolvedVideoTheme) {
  return getBoundedSlotDiagnostic({
    theme,
    boxNeighbor: createBoundedNeighbor("publicMap.frame", "sketch.box"),
    motionKinds: ["reveal"],
    motionNeighbor: createBoundedNeighbor(
      "publicMap.disclosure",
      "motion.reveal.easing",
    ),
  });
}

function _createOnePublicIndexSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  location: Readonly<Input["locations"][number]>,
  index: number,
): SingleLineTextSlot {
  const center = _getPublicDisplacedPoint(location);
  const baseSlot = getStockRawSlot(theme, {
    item: BOUNDED_LOCATION_ITEM,
    slotId: `locations.${index}.publicIndex`,
    fieldPath: ["locations", index],
    text: String(index + 1),
    x: center.cx,
    y: center.cy + 4,
    width: 16,
    anchor: "middle",
    roleName: "data",
  });
  const circleRect = getBoundedCircleBounds({
    slot: baseSlot,
    centerX: center.cx,
    centerY: center.cy,
    innerRadius: PUBLIC_DOT_RADIUS,
    container: PUBLIC_MAP_INNER,
  });
  const paint = getStockTextPaint(baseSlot);
  const otherCircles = input.locations.flatMap((other, otherIndex) => {
    return otherIndex === index
      ? []
      : [_getCircleBox(_getPublicDisplacedPoint(other), PUBLIC_DOT_RADIUS)];
  });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: paint ? [paint] : [],
      initial: createBoundedEdgesFromRect(circleRect),
      obstacles: otherCircles,
    }),
    ..._getPublicSlotDiagnostic(theme),
  };
}

function _createPublicIndexSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot[] {
  return input.locations.map((location, index) => {
    return _createOnePublicIndexSlot(input, theme, location, index);
  });
}

/** Declares local and public map marker index slots for Bounded Location. */
export function getBoundedMapMarkerSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: Readonly<BoundedThemeMetrics>,
): SingleLineTextSlot[] {
  return [
    ..._createLocalIndexSlots(input, theme, metrics),
    ..._createPublicIndexSlots(input, theme),
  ];
}
