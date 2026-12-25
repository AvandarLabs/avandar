import {
  MARKER_REACH,
  PLACE_RADIUS,
  ROD_FOOT_RANGE,
  ROD_FOOT_Y,
  ROD_TIP_RADIUS,
  TABLE,
} from "./coordinationPlan.constants";
import type { Obstacle, RodGrip, StagePoint } from "./coordinationPlan.types";

type Options = Readonly<{
  /** The centers of the markers that stay where they are. */
  standing: readonly StagePoint[];
  grip: RodGrip;
}>;

/** One standing marker and the way the carried one is held. */
type RodOptions = Readonly<{ marker: StagePoint; grip: RodGrip }>;

/** How far the marker's center stays inside the table's edge. */
const TABLE_ROOM = { side: 11, top: 14, bottom: 53 } as const;

/** Makes a rectangular obstacle around a center. */
function _getBox({
  center,
  halfWidth,
  halfHeight,
}: Readonly<{
  center: StagePoint;
  halfWidth: number;
  halfHeight: number;
}>): Obstacle {
  return [
    { x: 1, y: 0, limit: center.x + halfWidth },
    { x: -1, y: 0, limit: halfWidth - center.x },
    { x: 0, y: 1, limit: center.y + halfHeight },
    { x: 0, y: -1, limit: halfHeight - center.y },
  ];
}

/** Where the marker's center would put the rod across a standing marker. */
function _getRodObstacle({ marker, grip }: RodOptions): Obstacle {
  const halfWidth = MARKER_REACH.x + ROD_TIP_RADIUS;
  const shift = marker.x - grip.x + grip.lean * grip.y;
  const leans = [-MARKER_REACH.y, MARKER_REACH.y].map((edge) => {
    return grip.lean * (marker.y + edge);
  });
  return [
    { x: 1, y: -grip.lean, limit: shift + halfWidth - Math.min(...leans) },
    { x: -1, y: grip.lean, limit: halfWidth - shift + Math.max(...leans) },
    { x: 0, y: 1, limit: marker.y + MARKER_REACH.y - grip.y },
  ];
}

/** Where the clasp at a marker's side would touch a standing marker. */
function _getClaspObstacles({ marker, grip }: RodOptions): readonly Obstacle[] {
  return grip.x === 0
    ? []
    : [
        _getBox({
          center: { x: marker.x - grip.x / 2, y: marker.y - grip.y },
          halfWidth: MARKER_REACH.x + Math.abs(grip.x) / 2 + ROD_TIP_RADIUS,
          halfHeight: MARKER_REACH.y + ROD_TIP_RADIUS,
        }),
      ];
}

/** Keeps the foot of a leaning rod where the handler can stand. */
function _getFootObstacles(grip: RodGrip): readonly Obstacle[] {
  const shift = grip.x + grip.lean * (ROD_FOOT_Y - grip.y);
  return grip.lean === 0
    ? []
    : [
        [{ x: 1, y: -grip.lean, limit: ROD_FOOT_RANGE.left - shift }],
        [{ x: -1, y: grip.lean, limit: shift - ROD_FOOT_RANGE.right }],
      ];
}

/** Keeps the marker on the table and above the people at its near edge. */
function _getTableObstacles(): readonly Obstacle[] {
  return [
    [{ x: 1, y: 0, limit: TABLE.x + TABLE_ROOM.side }],
    [{ x: -1, y: 0, limit: TABLE_ROOM.side - TABLE.x - TABLE.width }],
    [{ x: 0, y: 1, limit: TABLE.y + TABLE_ROOM.top }],
    [{ x: 0, y: -1, limit: TABLE_ROOM.bottom - TABLE.y - TABLE.height }],
  ];
}

/** Lists where the carried marker itself would touch something. */
export function getMarkerObstacles(
  standing: readonly StagePoint[],
): readonly Obstacle[] {
  return [
    ..._getTableObstacles(),
    ...standing.map((center) => {
      return _getBox({
        center,
        halfWidth: MARKER_REACH.x * 2,
        halfHeight: MARKER_REACH.y * 2,
      });
    }),
  ];
}

/** Lists where the rod that holds the marker would touch something. */
export function getRodObstacles({
  standing,
  grip,
}: Options): readonly Obstacle[] {
  return [
    ..._getFootObstacles(grip),
    ...standing.flatMap((marker) => {
      return [
        _getRodObstacle({ marker, grip }),
        ..._getClaspObstacles({ marker, grip }),
      ];
    }),
  ];
}

/** The area where a carried marker would cover part of a place's outline. */
export function getPlaceObstacle(center: StagePoint): Obstacle {
  const diagonal = PLACE_RADIUS * Math.SQRT2 + MARKER_REACH.x + MARKER_REACH.y;
  return [
    ..._getBox({
      center,
      halfWidth: PLACE_RADIUS + MARKER_REACH.x,
      halfHeight: PLACE_RADIUS + MARKER_REACH.y,
    }),
    ...[-1, 1].flatMap((x) => {
      return [-1, 1].map((y) => {
        return { x, y, limit: diagonal + x * center.x + y * center.y };
      });
    }),
  ];
}
