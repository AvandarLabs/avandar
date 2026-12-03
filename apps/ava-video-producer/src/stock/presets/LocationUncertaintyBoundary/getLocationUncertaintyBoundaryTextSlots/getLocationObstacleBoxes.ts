import {
  LOCATION_UNIT_HALF_STROKE,
  type LocationFramePose,
  type LocationPoint,
  type LocationThemeMetrics,
} from "../LocationUncertaintyBoundaryTextGeometry";
import {
  getLocationBracketPolygons,
  getLocationPolylinePolygons,
} from "./getLocationPolylinePolygons";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { getAssignmentsFromLocations } from "../getAssignmentsFromLocations";
import type { Input } from "../LocationUncertaintyBoundary.schema";

type LocationAssignment = ReturnType<
  typeof getAssignmentsFromLocations
>[number];

type LocationObstacleContext = {
  input: Readonly<Input>;
  assignments: readonly LocationAssignment[];
  possibleDistricts: ReadonlySet<number>;
  focusedIndex: number;
  metrics: LocationThemeMetrics;
};

type LocationObstacleKind = "box" | "shape" | "plain";
type LocationBoxObstacle = Readonly<{
  shape: "box";
  box: StockObstacleBox;
  kind: LocationObstacleKind;
  motion?: "reveal";
}>;
type LocationPolygonObstacle = Readonly<{
  shape: "polygon";
  points: readonly LocationPoint[];
  kind: LocationObstacleKind;
  motion?: "reveal";
}>;
type LocationCircleObstacle = Readonly<{
  shape: "circle";
  cx: number;
  cy: number;
  radius: number;
  kind: LocationObstacleKind;
  motion?: "reveal";
}>;

/** Exact 2D obstacle primitive with sketch and reveal-motion tags. */
export type LocationObstacle =
  | LocationBoxObstacle
  | LocationPolygonObstacle
  | LocationCircleObstacle;

function _createBox(
  box: StockObstacleBox,
  kind: LocationObstacleKind,
  motion?: "reveal",
): LocationObstacle {
  return { shape: "box", box, kind, motion };
}

function _createPolygons(
  polygons: ReadonlyArray<readonly LocationPoint[]>,
  kind: LocationObstacleKind,
  motion?: "reveal",
): LocationObstacle[] {
  return polygons.map((points) => {
    return { shape: "polygon", points, kind, motion };
  });
}

function _createBracketQuads(
  bracketX: number,
  bracketY: number,
  motion?: "reveal",
): LocationObstacle[] {
  return _createPolygons(
    getLocationBracketPolygons(bracketX, bracketY, LOCATION_UNIT_HALF_STROKE),
    "shape",
    motion,
  );
}

function _createRuledOutDistrictParts(
  anchor: LocationPoint,
  index: number,
  metrics: Readonly<LocationThemeMetrics>,
): LocationObstacle[] {
  const connectorY = 120 + index * 40;
  const markY = 124 + index * 40;
  const connector = getLocationPolylinePolygons({
    points: [anchor, { x: 430, y: connectorY }, { x: 474, y: connectorY }],
    halfStroke: metrics.connectorHalf,
  });
  return [
    ..._createPolygons(connector, "shape"),
    _createBox(
      {
        xMin: 918,
        xMax: 930,
        yMin: markY - metrics.defaultHalf,
        yMax: markY + metrics.defaultHalf,
      },
      "shape",
    ),
  ];
}

function _getStaticDistrictObstacles(
  context: Readonly<LocationObstacleContext>,
): LocationObstacle[] {
  const { input, possibleDistricts, metrics } = context;
  return input.districts.flatMap((district, index) => {
    const polygonPoints = district.polygon.map(([pointX, pointY]) => {
      return { x: 50 + pointX * 3.6, y: 140 + pointY * 3.6 };
    });
    const strokes = getLocationPolylinePolygons({
      points: polygonPoints,
      halfStroke: LOCATION_UNIT_HALF_STROKE,
      closed: true,
    });
    const ruledOut = possibleDistricts.has(index)
      ? []
      : _createRuledOutDistrictParts(polygonPoints[0], index, metrics);
    return [
      { shape: "polygon", points: polygonPoints, kind: "shape" },
      ..._createPolygons(strokes, "shape"),
      ...ruledOut,
    ];
  });
}

function _getDynamicDistrictObstacles(
  context: Readonly<LocationObstacleContext>,
  pose: Readonly<LocationFramePose>,
): LocationObstacle[] {
  const { input, possibleDistricts, metrics } = context;
  return input.districts.flatMap((district, index) => {
    if (!possibleDistricts.has(index)) {
      return [];
    }
    const deltaY = -8 * pose.lift;
    const anchor = {
      x: 50 + district.polygon[0][0] * 3.6,
      y: 140 + district.polygon[0][1] * 3.6,
    };
    const connectorY = 120 + index * 40 + deltaY;
    const markY = 124 + index * 40 + deltaY;
    const connector = getLocationPolylinePolygons({
      points: [anchor, { x: 430, y: connectorY }, { x: 474, y: connectorY }],
      halfStroke: metrics.connectorHalf,
    });
    const mark = getLocationPolylinePolygons({
      points: [
        { x: 918, y: markY },
        { x: 922, y: markY + 4 },
        { x: 930, y: markY - 6 },
      ],
      halfStroke: metrics.defaultHalf,
    });
    return [
      ..._createPolygons(connector, "shape", "reveal"),
      ..._createPolygons(mark, "shape", "reveal"),
    ];
  });
}

function _getStaticLocationObstacles(
  context: Readonly<LocationObstacleContext>,
): LocationObstacle[] {
  return context.assignments.flatMap((location, index) => {
    const isFocused = index === context.focusedIndex;
    const x = 50 + location.x * 3.6;
    const y = 140 + location.y * 3.6;
    const connector = getLocationPolylinePolygons({
      points: [
        { x, y },
        { x: 420, y: 328 + index * 31 },
        { x: 440, y: 328 + index * 31 },
      ],
      halfStroke: isFocused
        ? context.metrics.defaultHalf
        : context.metrics.connectorHalf,
    });
    const bracket =
      location.district >= 0 ? _createBracketQuads(850, 318 + index * 31) : [];
    return [
      {
        shape: "circle",
        cx: x,
        cy: y,
        radius: isFocused ? 5 + context.metrics.defaultHalf : 3,
        kind: isFocused ? "shape" : "plain",
      },
      ..._createPolygons(connector, "shape"),
      ...bracket,
    ];
  });
}

function _getDynamicLocationObstacles(
  context: Readonly<LocationObstacleContext>,
  pose: Readonly<LocationFramePose>,
): LocationObstacle[] {
  return context.assignments.flatMap((location, index) => {
    const isFocused = index === context.focusedIndex;
    const x = 50 + location.x * 3.6;
    const y = 140 + location.y * 3.6;
    const radius = location.radius * 3.6 * pose.footprintRamp;
    const footprint: LocationObstacle[] =
      (isFocused || context.input.showOtherFootprints) && radius > 0
        ? [
            {
              shape: "circle",
              cx: x,
              cy: y,
              radius: radius + context.metrics.outlineHalf,
              kind: "shape",
              motion: "reveal",
            },
          ]
        : [];
    const bracket =
      location.district < 0
        ? _createBracketQuads(
            850 + 30 * pose.bracketRamp,
            318 + index * 31,
            "reveal",
          )
        : [];
    return [...footprint, ...bracket];
  });
}

/** Collects every stationary map, polygon, pin, and static bracket obstacle. */
export function getLocationStaticObstacles(
  context: Readonly<LocationObstacleContext>,
  includeFocusedBox: boolean,
): LocationObstacle[] {
  const half = LOCATION_UNIT_HALF_STROKE;
  const mapFrame = _createBox(
    { xMin: 50 - half, xMax: 410 + half, yMin: 140 - half, yMax: 500 + half },
    "box",
  );
  const focusHalf = context.metrics.defaultHalf;
  const focusY = 315 + context.focusedIndex * 31;
  const focusedBox: LocationObstacle[] = includeFocusedBox
    ? [
        _createBox(
          {
            xMin: 472 - focusHalf,
            xMax: 842 + focusHalf,
            yMin: focusY - focusHalf,
            yMax: focusY + 25 + focusHalf,
          },
          "box",
        ),
      ]
    : [];
  return [
    mapFrame,
    ...focusedBox,
    ..._getStaticDistrictObstacles(context),
    ..._getStaticLocationObstacles(context),
  ];
}

/** Collects only the animated obstacles active at `pose`. */
export function getLocationObstacleBoxes(
  context: Readonly<LocationObstacleContext>,
  pose: Readonly<LocationFramePose>,
): LocationObstacle[] {
  return [
    ..._getDynamicDistrictObstacles(context, pose),
    ..._getDynamicLocationObstacles(context, pose),
  ];
}
