import {
  getStrokeMiterJoinPolygon,
  type StrokePoint,
} from "../../../primitives/getStrokeObstacleBoxes";
import {
  SATCHEL_UNIT_HALF_STROKE,
  type SatchelExpensePose,
  type SatchelFramePose,
  type SatchelThemeMetrics,
} from "../SchoolCostSatchelTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../SchoolCostSatchel.schema";

const PERSON_SCALE = 70 / 48;

function _mix(progress: number, fromValue: number, toValue: number): number {
  return fromValue + (toValue - fromValue) * progress;
}

function _getBoxFromPoints(
  points: readonly StrokePoint[],
  padding: number,
): StockObstacleBox {
  const xCoordinates = points.map((point) => {
    return point.x;
  });
  const yCoordinates = points.map((point) => {
    return point.y;
  });
  return {
    xMin: Math.min(...xCoordinates) - padding,
    xMax: Math.max(...xCoordinates) + padding,
    yMin: Math.min(...yCoordinates) - padding,
    yMax: Math.max(...yCoordinates) + padding,
  };
}

function _getMiterCornerPoints(
  previousPoint: StrokePoint,
  vertexPoint: StrokePoint,
  nextPoint: StrokePoint,
  halfStroke: number,
): readonly StrokePoint[] {
  return (
    getStrokeMiterJoinPolygon({
      previousPoint,
      vertexPoint,
      nextPoint,
      halfStroke,
    }) ?? [vertexPoint]
  );
}

function _getWorksurfaceBox(): StockObstacleBox {
  const vertices: readonly StrokePoint[] = [
    { x: 325, y: 304 },
    { x: 923, y: 304 },
    { x: 909, y: 320 },
    { x: 311, y: 320 },
  ];
  const corners = vertices.flatMap((vertexPoint, index) => {
    const previousPoint =
      vertices[(index + vertices.length - 1) % vertices.length];
    const nextPoint = vertices[(index + 1) % vertices.length];
    return [
      vertexPoint,
      ..._getMiterCornerPoints(
        previousPoint,
        vertexPoint,
        nextPoint,
        SATCHEL_UNIT_HALF_STROKE,
      ),
    ];
  });
  return _getBoxFromPoints(corners, 0);
}

function _getHandBox(opening: number, emphasisHalf: number): StockObstacleBox {
  const startPoint: StrokePoint = { x: 245, y: 240 };
  const elbowPoint: StrokePoint = { x: 263, y: 250 };
  const tipPoint: StrokePoint = { x: 275, y: _mix(opening, 254, 231) };
  const miterPoints = _getMiterCornerPoints(
    startPoint,
    elbowPoint,
    tipPoint,
    emphasisHalf,
  );
  const capPoints: readonly StrokePoint[] = [
    { x: startPoint.x - emphasisHalf, y: startPoint.y - emphasisHalf },
    { x: startPoint.x + emphasisHalf, y: startPoint.y + emphasisHalf },
    { x: tipPoint.x - emphasisHalf, y: tipPoint.y - emphasisHalf },
    { x: tipPoint.x + emphasisHalf, y: tipPoint.y + emphasisHalf },
  ];
  return _getBoxFromPoints(
    [startPoint, elbowPoint, tipPoint, ...miterPoints, ...capPoints],
    0,
  );
}

function _getFlapBox(opening: number, defaultHalf: number): StockObstacleBox {
  const edgeY = _mix(opening, 270, 226);
  const controlY = _mix(opening, 277, 214);
  const apexY = 0.5 * (edgeY + controlY);
  const leftCorner: StrokePoint = { x: 263, y: edgeY };
  const rightCorner: StrokePoint = { x: 309, y: edgeY };
  const controlPoint: StrokePoint = { x: 286, y: controlY };
  const leftMiter = _getMiterCornerPoints(
    { x: 263, y: 253 },
    leftCorner,
    controlPoint,
    defaultHalf,
  );
  const rightMiter = _getMiterCornerPoints(
    controlPoint,
    rightCorner,
    { x: 309, y: 253 },
    defaultHalf,
  );
  const points: readonly StrokePoint[] = [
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
  const halfStroke = SATCHEL_UNIT_HALF_STROKE;
  return [
    {
      xMin: 333 - halfStroke,
      xMax: 333 + halfStroke,
      yMin: 487,
      yMax: 497 + halfStroke,
    },
    {
      xMin: 333 - halfStroke,
      xMax: 915 + halfStroke,
      yMin: 497 - halfStroke,
      yMax: 497 + halfStroke,
    },
    {
      xMin: 915 - halfStroke,
      xMax: 915 + halfStroke,
      yMin: 487,
      yMax: 497 + halfStroke,
    },
    {
      xMin: 624 - halfStroke,
      xMax: 624 + halfStroke,
      yMin: 497 - halfStroke,
      yMax: 510,
    },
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
