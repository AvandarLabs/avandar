import {
  MARKER_REACH,
  PLACE_RADIUS,
  ROD_FOOT_RANGE,
  ROD_FOOT_Y,
  ROD_TIP_RADIUS,
  TABLE,
} from "./coordinationPlan.constants";
import type {
  HalfPlane,
  Obstacle,
  RodGrip,
  StagePoint,
} from "./coordinationPlan.types";

/** Something that stays where it is, seen from its center. */
type Shape = {
  center: StagePoint;

  /** The directions its sides face. */
  sides: readonly StagePoint[];

  /** How far it reaches from its center in one direction. */
  getReach: (side: Readonly<StagePoint>) => number;
};

/** How a rod is held, and whether its thicker end runs along all of it. */
type RodOptions = {
  grip: RodGrip;

  /** Whether the rod grows out to the marker or goes back in. */
  isExtending?: boolean;
};

/** A straight stretch of the rod, seen from the marker's center. */
type RodPart = { from: StagePoint; to: StagePoint };

/** How far the marker's center stays inside the table's edge. */
const TABLE_ROOM = { side: 11, top: 14, bottom: 51 } as const;

/** How far the bend of the rod stays inside the table's edge. */
const BEND_ROOM = 2.5;

/** Half the thickest line a rod is drawn with. */
const ROD_HALF_WIDTH = 1.25;

/** The room the rod keeps from a place's outline, with half that outline. */
const OUTLINE_ROOM = 0.6;

/** How many sides stand for the round outline of a place. */
const NUM_DISC_SIDES = 16;

/** The four directions the sides of an upright box face. */
const BOX_SIDES: ReadonlyArray<Readonly<StagePoint>> = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

/** The directions the sides of a place face. */
const DISC_SIDES: ReadonlyArray<Readonly<StagePoint>> = Array.from(
  { length: NUM_DISC_SIDES },
  (_unused, index) => {
    const angle = (index / NUM_DISC_SIDES) * Math.PI * 2;
    return { x: Math.cos(angle), y: Math.sin(angle) };
  },
);

/** Measures how far a point lies in the direction a side faces. */
function _getAlong({
  side,
  point,
}: Readonly<Record<"side" | "point", StagePoint>>): number {
  return side.x * point.x + side.y * point.y;
}

/** The box a standing marker takes, with some room around it. */
function _getMarkerShape({
  center,
  reach,
}: Readonly<Record<"center" | "reach", StagePoint>>): Shape {
  return {
    center,
    sides: BOX_SIDES,
    getReach: (side) => {
      return Math.abs(side.x) * reach.x + Math.abs(side.y) * reach.y;
    },
  };
}

/** The outline of a place, with some room around it. */
function _getPlaceShape({
  center,
  room,
}: Readonly<{ center: StagePoint; room: number }>): Shape {
  return {
    center,
    sides: DISC_SIDES,
    getReach: () => {
      return PLACE_RADIUS + room;
    },
  };
}

/** Where the marker's center would put a part of the rod across a shape. */
function _getPartObstacle({
  shape: { center, sides, getReach },
  part: { from, to },
}: Readonly<{ shape: Shape; part: RodPart }>): Obstacle {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const across = {
    x: (from.y - to.y) / (length || 1),
    y: (to.x - from.x) / (length || 1),
  };
  const own =
    length > 0 ? [across, { x: -across.x, y: -across.y }] : ([] as const);
  return [...sides, ...own].map((side): HalfPlane => {
    const nearest = Math.min(
      _getAlong({ side, point: from }),
      _getAlong({ side, point: to }),
    );
    return {
      ...side,
      limit: _getAlong({ side, point: center }) + getReach(side) - nearest,
    };
  });
}

/** Splits a held rod into its arm and the long part down to the hand. */
function _getRodParts({
  contact,
  bend,
  lean,
}: Readonly<RodGrip>): readonly RodPart[] {
  // Nothing stands below the hand, so the rod may as well be longer.
  const depth = ROD_FOOT_Y;
  return [
    { from: contact, to: bend },
    { from: bend, to: { x: bend.x + lean * depth, y: bend.y + depth } },
  ];
}

/** Lists where any part of the rod would touch one of some shapes. */
function _getRodObstacles({
  grip,
  isExtending = false,
  getShape,
}: Readonly<
  RodOptions & {
    /** Makes a shape that is larger by half the thickness of what passes. */
    getShape: (halfWidth: number) => Shape;
  }
>): readonly Obstacle[] {
  const halfWidth = isExtending ? ROD_TIP_RADIUS : ROD_HALF_WIDTH;
  return [
    ..._getRodParts(grip).map((part) => {
      return _getPartObstacle({ part, shape: getShape(halfWidth) });
    }),
    _getPartObstacle({
      part: { from: grip.contact, to: grip.contact },
      shape: getShape(ROD_TIP_RADIUS),
    }),
  ];
}

/** Lists where the rod that holds the marker would touch a standing one. */
export function getRodObstacles({
  standing,
  ...rod
}: Readonly<
  RodOptions & {
    /** The centers of the markers that stay where they are. */
    standing: readonly StagePoint[];
  }
>): readonly Obstacle[] {
  return standing.flatMap((center) => {
    return _getRodObstacles({
      ...rod,
      getShape: (halfWidth) => {
        return _getMarkerShape({
          center,
          reach: {
            x: MARKER_REACH.x + halfWidth,
            y: MARKER_REACH.y + halfWidth,
          },
        });
      },
    });
  });
}

/** Lists where the rod that holds the marker would cross a place. */
export function getRodPlaceObstacles({
  places,
  ...rod
}: Readonly<
  RodOptions & {
    /** The centers of all places. */
    places: readonly StagePoint[];
  }
>): readonly Obstacle[] {
  return places.flatMap((center) => {
    return _getRodObstacles({
      ...rod,
      getShape: (halfWidth) => {
        return _getPlaceShape({ center, room: halfWidth + OUTLINE_ROOM });
      },
    });
  });
}

/** Keeps the foot of the rod where the handler can stand. */
export function getFootObstacles({
  bend,
  lean,
}: Readonly<RodGrip>): readonly Obstacle[] {
  const shift = bend.x + lean * (ROD_FOOT_Y - bend.y);
  return [
    [{ x: 1, y: -lean, limit: ROD_FOOT_RANGE.left - shift }],
    [{ x: -1, y: lean, limit: shift - ROD_FOOT_RANGE.right }],
  ];
}

/** Keeps the bend of the rod on the table. */
export function getBendObstacles({
  bend,
}: Readonly<RodGrip>): readonly Obstacle[] {
  const { x, y, width } = TABLE;
  return [
    [{ x: 1, y: 0, limit: x + BEND_ROOM - bend.x }],
    [{ x: -1, y: 0, limit: bend.x + BEND_ROOM - x - width }],
    [{ x: 0, y: 1, limit: y + BEND_ROOM - bend.y }],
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

/** Where the center of a shape as large as a marker would touch another. */
const CENTER: Readonly<RodPart> = { from: { x: 0, y: 0 }, to: { x: 0, y: 0 } };

/** Lists where the carried marker itself would touch something. */
export function getMarkerObstacles(
  standing: readonly StagePoint[],
): readonly Obstacle[] {
  return [
    ..._getTableObstacles(),
    ...standing.map((center) => {
      return _getPartObstacle({
        part: CENTER,
        shape: _getMarkerShape({
          center,
          reach: { x: MARKER_REACH.x * 2, y: MARKER_REACH.y * 2 },
        }),
      });
    }),
  ];
}

/** The area where a carried marker would cover part of a place's outline. */
export function getPlaceObstacle(center: Readonly<StagePoint>): Obstacle {
  return DISC_SIDES.map((side) => {
    return {
      ...side,
      limit:
        _getAlong({ side, point: center }) +
        PLACE_RADIUS +
        Math.abs(side.x) * MARKER_REACH.x +
        Math.abs(side.y) * MARKER_REACH.y,
    };
  });
}
