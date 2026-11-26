import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ConvoyRouteDetour.schema";
import type { ConvoyFramePose } from "../ConvoyRouteDetourTextGeometry";

type Point = Readonly<{ x: number; y: number }>;

const SVG_MITER_LIMIT = 4;

const VEHICLE_OUTLINES: Record<
  Input["vehicle"],
  ReadonlyArray<ReadonlyArray<readonly [number, number]>>
> = {
  truck: [
    [
      [-21, -15],
      [5, -15],
      [5, -10],
      [16, -10],
      [23, 0],
      [23, 9],
      [-21, 9],
      [-21, -15],
    ],
    [
      [7, -8],
      [14, -8],
      [19, 0],
      [7, 0],
      [7, -8],
    ],
  ],
  "cargo-bike": [
    [
      [-18, 8],
      [-6, -8],
      [8, 8],
      [-18, 8],
    ],
    [
      [-6, -8],
      [14, -8],
      [21, 8],
    ],
    [
      [12, -13],
      [19, -13],
    ],
    [
      [-9, -12],
      [-2, -12],
    ],
    [
      [-23, -17],
      [-10, -17],
      [-10, -4],
      [-23, -4],
      [-23, -17],
    ],
  ],
};

function _getMiterTip(
  previous: Point,
  vertex: Point,
  nextPoint: Point,
  halfStroke: number,
): Point | undefined {
  const inDx = previous.x - vertex.x;
  const inDy = previous.y - vertex.y;
  const outDx = nextPoint.x - vertex.x;
  const outDy = nextPoint.y - vertex.y;
  const inLength = Math.hypot(inDx, inDy);
  const outLength = Math.hypot(outDx, outDy);
  if (inLength === 0 || outLength === 0) {
    return undefined;
  }
  const unitInX = inDx / inLength;
  const unitInY = inDy / inLength;
  const unitOutX = outDx / outLength;
  const unitOutY = outDy / outLength;
  const bisectorX = -(unitInX + unitOutX);
  const bisectorY = -(unitInY + unitOutY);
  const bisectorLength = Math.hypot(bisectorX, bisectorY);
  const sinHalfAngle = Math.hypot(unitInX - unitOutX, unitInY - unitOutY) / 2;
  if (
    bisectorLength <= 0 ||
    sinHalfAngle <= 0 ||
    1 / sinHalfAngle > SVG_MITER_LIMIT
  ) {
    return undefined;
  }
  const miterDistance = halfStroke / sinHalfAngle;
  return {
    x: vertex.x + (bisectorX / bisectorLength) * miterDistance,
    y: vertex.y + (bisectorY / bisectorLength) * miterDistance,
  };
}

function _getRingMiterTips(
  ring: readonly Point[],
  halfStroke: number,
): Point[] {
  return ring.slice(1, -1).flatMap((vertex, index) => {
    const tip = _getMiterTip(ring[index], vertex, ring[index + 2], halfStroke);
    return tip ? [tip] : [];
  });
}

function _getAxisExtrema(
  bodyPoints: readonly Point[],
  miterTips: readonly Point[],
  wheels: readonly Point[],
  axis: "x" | "y",
  defaultHalf: number,
): readonly [number, number] {
  const wheelPad = 6 + defaultHalf;
  const values = [
    ...bodyPoints.flatMap((point) => {
      return [point[axis] - defaultHalf, point[axis] + defaultHalf];
    }),
    ...miterTips.map((tip) => {
      return tip[axis];
    }),
    ...wheels.flatMap((wheel) => {
      return [wheel[axis] - wheelPad, wheel[axis] + wheelPad];
    }),
  ];
  return [Math.min(...values), Math.max(...values)];
}

function _getVehicleBoxAtPose(
  vehicle: Input["vehicle"],
  pose: Readonly<ConvoyFramePose>,
  defaultHalf: number,
): StockObstacleBox {
  const cos = Math.cos(pose.heading);
  const sin = Math.sin(pose.heading);
  const rotate = ([x, y]: readonly [number, number]): Point => {
    return {
      x: pose.vehicleX + x * cos - y * sin,
      y: pose.vehicleY + x * sin + y * cos,
    };
  };
  const rings = VEHICLE_OUTLINES[vehicle].map((ring) => {
    return ring.map(rotate);
  });
  const miterTips = rings.flatMap((ring) => {
    return _getRingMiterTips(ring, defaultHalf);
  });
  const bodyPoints = rings.flat();
  const wheels = ([-14, 16] as const).map((wheelX) => {
    return rotate([wheelX, 10]);
  });
  const [xMin, xMax] = _getAxisExtrema(
    bodyPoints,
    miterTips,
    wheels,
    "x",
    defaultHalf,
  );
  const [yMin, yMax] = _getAxisExtrema(
    bodyPoints,
    miterTips,
    wheels,
    "y",
    defaultHalf,
  );
  return { xMin, xMax, yMin, yMax };
}

/** Returns rotated truck or cargo-bike bounding boxes across every pose. */
export function getConvoyVehicleBoxes(
  vehicle: Input["vehicle"],
  timeline: readonly ConvoyFramePose[],
  defaultHalf: number,
): StockObstacleBox[] {
  return timeline.map((pose) => {
    return _getVehicleBoxAtPose(vehicle, pose, defaultHalf);
  });
}
