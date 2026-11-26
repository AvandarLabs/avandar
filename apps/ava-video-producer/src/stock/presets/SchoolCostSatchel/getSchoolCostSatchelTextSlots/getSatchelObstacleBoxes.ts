import {
  SATCHEL_UNIT_HALF_STROKE,
  type SatchelExpensePose,
  type SatchelFramePose,
  type SatchelThemeMetrics,
} from "../SchoolCostSatchelTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../SchoolCostSatchel.schema";

type Point = Readonly<{ x: number; y: number }>;

const PERSON_SCALE = 70 / 48;
const MITER_LIMIT = 4;

function _mix(progress: number, fromValue: number, toValue: number): number {
  return fromValue + (toValue - fromValue) * progress;
}

function _getBoxFromPoints(
  points: readonly Point[],
  pad: number,
): StockObstacleBox {
  const xs = points.map((point) => {
    return point.x;
  });
  const ys = points.map((point) => {
    return point.y;
  });
  return {
    xMin: Math.min(...xs) - pad,
    xMax: Math.max(...xs) + pad,
    yMin: Math.min(...ys) - pad,
    yMax: Math.max(...ys) + pad,
  };
}

function _getOuterCorner(
  vertex: Point,
  unitEdge: Point,
  unitBisector: Point,
  halfStroke: number,
): Point {
  const normalX = -unitEdge.y;
  const normalY = unitEdge.x;
  const sign =
    normalX * unitBisector.x + normalY * unitBisector.y >= 0 ? 1 : -1;
  return {
    x: vertex.x + sign * normalX * halfStroke,
    y: vertex.y + sign * normalY * halfStroke,
  };
}

function _getUnitVector(origin: Point, target: Point): Point | undefined {
  const length = Math.hypot(target.x - origin.x, target.y - origin.y);
  return length > 1e-9
    ? { x: (target.x - origin.x) / length, y: (target.y - origin.y) / length }
    : undefined;
}

function _getMiterCorner(
  prev: Point,
  vertex: Point,
  next: Point,
  halfStroke: number,
): readonly Point[] {
  const unitIn = _getUnitVector(vertex, prev);
  const unitOut = _getUnitVector(vertex, next);
  if (!unitIn || !unitOut) {
    return [vertex];
  }
  const sinHalf = Math.hypot(unitIn.x - unitOut.x, unitIn.y - unitOut.y) / 2;
  const bisectorX = -(unitIn.x + unitOut.x);
  const bisectorY = -(unitIn.y + unitOut.y);
  const bisectorLength = Math.hypot(bisectorX, bisectorY);
  if (sinHalf <= 1e-9 || bisectorLength <= 1e-9) {
    return [vertex];
  }
  const unitBisector = {
    x: bisectorX / bisectorLength,
    y: bisectorY / bisectorLength,
  };
  const firstCorner = _getOuterCorner(vertex, unitIn, unitBisector, halfStroke);
  const secondCorner = _getOuterCorner(
    vertex,
    unitOut,
    unitBisector,
    halfStroke,
  );
  if (1 / sinHalf > MITER_LIMIT) {
    return [vertex, firstCorner, secondCorner];
  }
  const miterLength = halfStroke / sinHalf;
  return [
    vertex,
    firstCorner,
    {
      x: vertex.x + unitBisector.x * miterLength,
      y: vertex.y + unitBisector.y * miterLength,
    },
    secondCorner,
  ];
}

function _getWorksurfaceBox(): StockObstacleBox {
  const vertices: readonly Point[] = [
    { x: 325, y: 304 },
    { x: 923, y: 304 },
    { x: 909, y: 320 },
    { x: 311, y: 320 },
  ];
  const corners = vertices.flatMap((vertex, index) => {
    const prev = vertices[(index + vertices.length - 1) % vertices.length];
    const next = vertices[(index + 1) % vertices.length];
    return [
      vertex,
      ..._getMiterCorner(prev, vertex, next, SATCHEL_UNIT_HALF_STROKE),
    ];
  });
  return _getBoxFromPoints(corners, 0);
}

function _getHandBox(opening: number, emphasisHalf: number): StockObstacleBox {
  const start: Point = { x: 245, y: 240 };
  const elbow: Point = { x: 263, y: 250 };
  const tip: Point = { x: 275, y: _mix(opening, 254, 231) };
  const miterPoints = _getMiterCorner(start, elbow, tip, emphasisHalf);
  const capPoints: readonly Point[] = [
    { x: start.x - emphasisHalf, y: start.y - emphasisHalf },
    { x: start.x + emphasisHalf, y: start.y + emphasisHalf },
    { x: tip.x - emphasisHalf, y: tip.y - emphasisHalf },
    { x: tip.x + emphasisHalf, y: tip.y + emphasisHalf },
  ];
  return _getBoxFromPoints(
    [start, elbow, tip, ...miterPoints, ...capPoints],
    0,
  );
}

function _getFlapBox(opening: number, defaultHalf: number): StockObstacleBox {
  const edgeY = _mix(opening, 270, 226);
  const ctrlY = _mix(opening, 277, 214);
  const apexY = 0.5 * (edgeY + ctrlY);
  const leftCorner: Point = { x: 263, y: edgeY };
  const rightCorner: Point = { x: 309, y: edgeY };
  const control: Point = { x: 286, y: ctrlY };
  const leftMiter = _getMiterCorner(
    { x: 263, y: 253 },
    leftCorner,
    control,
    defaultHalf,
  );
  const rightMiter = _getMiterCorner(
    control,
    rightCorner,
    { x: 309, y: 253 },
    defaultHalf,
  );
  const points: readonly Point[] = [
    { x: 263 - defaultHalf, y: 253 },
    { x: 309 + defaultHalf, y: 253 },
    { x: 286, y: apexY - defaultHalf },
    { x: 286, y: apexY + defaultHalf },
    ...leftMiter,
    ...rightMiter,
  ];
  return _getBoxFromPoints(points, 0);
}

function _getExpenseObjectBox(
  expensePose: Readonly<SatchelExpensePose>,
  defaultHalf: number,
): StockObstacleBox {
  const { x, y, object } = expensePose;
  if (object === "book") {
    return {
      xMin: x - 25 - defaultHalf,
      xMax: x + 25 + defaultHalf,
      yMin: y - 21 - defaultHalf,
      yMax: y + 25 + defaultHalf,
    };
  }
  if (object === "ticket") {
    return {
      xMin: x - 29 - defaultHalf,
      xMax: x + 29 + defaultHalf,
      yMin: y - 15 - defaultHalf,
      yMax: y + 15 + defaultHalf,
    };
  }
  if (object === "clothing") {
    return {
      xMin: x - 30 - defaultHalf,
      xMax: x + 30 + defaultHalf,
      yMin: y - 23 - defaultHalf,
      yMax: y + 25 + defaultHalf,
    };
  }
  if (object === "meal") {
    const halfWidth = Math.max(30, 28 + defaultHalf);
    return {
      xMin: x - halfWidth,
      xMax: x + halfWidth,
      yMin: y - 31,
      yMax: y + 24 + defaultHalf,
    };
  }
  return {
    xMin: x - 20 - defaultHalf,
    xMax: x + 20 + defaultHalf,
    yMin: y - 28 - defaultHalf,
    yMax: y + 28 + defaultHalf,
  };
}

function _getStaticSettingBoxes(
  metrics: Readonly<SatchelThemeMetrics>,
): StockObstacleBox[] {
  return [
    {
      xMin: 65 - metrics.emphasisHalf,
      xMax: 195 + metrics.emphasisHalf,
      yMin: 160 - metrics.emphasisHalf,
      yMax: 305,
    },
    {
      xMin: 45,
      xMax: 305,
      yMin: 310 - SATCHEL_UNIT_HALF_STROKE,
      yMax: 310 + SATCHEL_UNIT_HALF_STROKE,
    },
    {
      xMin: 245 - 10 * PERSON_SCALE - metrics.personStrokeHalf,
      xMax: 245 + 10 * PERSON_SCALE + metrics.personStrokeHalf,
      yMin: 237 - 21 * PERSON_SCALE - metrics.personStrokeHalf,
      yMax: 237 + 25 * PERSON_SCALE + metrics.personStrokeHalf,
    },
    {
      xMin: 263 - metrics.defaultHalf,
      xMax: 309 + metrics.defaultHalf,
      yMin: 253 - metrics.defaultHalf,
      yMax: 296 + metrics.defaultHalf,
    },
    _getWorksurfaceBox(),
  ];
}

function _getTotalBracketBoxes(): StockObstacleBox[] {
  const half = SATCHEL_UNIT_HALF_STROKE;
  return [
    { xMin: 333 - half, xMax: 333 + half, yMin: 487, yMax: 497 + half },
    { xMin: 333 - half, xMax: 915 + half, yMin: 497 - half, yMax: 497 + half },
    { xMin: 915 - half, xMax: 915 + half, yMin: 487, yMax: 497 + half },
    { xMin: 624 - half, xMax: 624 + half, yMin: 497 - half, yMax: 510 },
  ];
}

/** Returns all painted non-text obstacle boxes at one satchel frame pose. */
export function getSatchelObstacleBoxes(
  input: Readonly<Input>,
  pose: Readonly<SatchelFramePose>,
  metrics: Readonly<SatchelThemeMetrics>,
): StockObstacleBox[] {
  const objectBoxes = pose.expenses
    .filter((expensePose) => {
      return expensePose.objectVisible;
    })
    .map((expensePose) => {
      return _getExpenseObjectBox(expensePose, metrics.defaultHalf);
    });
  const shareBarBoxes: StockObstacleBox[] = input.showExpenseShares
    ? pose.expenses
        .filter((expensePose) => {
          return expensePose.amountsMounted;
        })
        .map((expensePose) => {
          return {
            xMin: expensePose.targetX - 44,
            xMax: expensePose.targetX + 44,
            yMin: 453,
            yMax: 459,
          };
        })
    : [];
  const bracketBoxes = pose.revealOpacity > 0 ? _getTotalBracketBoxes() : [];
  return [
    ..._getStaticSettingBoxes(metrics),
    _getHandBox(pose.opening, metrics.emphasisHalf),
    _getFlapBox(pose.opening, metrics.defaultHalf),
    ...objectBoxes,
    ...shareBarBoxes,
    ...bracketBoxes,
  ];
}
