import {
  MATERIAL_UNIT_HALF_STROKE,
  type MaterialFramePose,
  type MaterialPoint,
  type MaterialThemeMetrics,
} from "../ComponentMaterialReturnTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ComponentMaterialReturn.schema";

const MITER_LIMIT = 4;

function _getSegmentBox(
  start: MaterialPoint,
  end: MaterialPoint,
  halfStroke: number,
): StockObstacleBox {
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  const length = Math.hypot(deltaX, deltaY);
  if (length === 0) {
    return {
      xMin: start.x - halfStroke,
      xMax: start.x + halfStroke,
      yMin: start.y - halfStroke,
      yMax: start.y + halfStroke,
    };
  }
  const normalX = Math.abs((-deltaY / length) * halfStroke);
  const normalY = Math.abs((deltaX / length) * halfStroke);
  return {
    xMin: Math.min(start.x, end.x) - normalX,
    xMax: Math.max(start.x, end.x) + normalX,
    yMin: Math.min(start.y, end.y) - normalY,
    yMax: Math.max(start.y, end.y) + normalY,
  };
}

function _getMiterJoin(
  previous: MaterialPoint,
  vertex: MaterialPoint,
  next: MaterialPoint,
  halfStroke: number,
): StockObstacleBox | undefined {
  const inLen = Math.hypot(previous.x - vertex.x, previous.y - vertex.y);
  const outLen = Math.hypot(next.x - vertex.x, next.y - vertex.y);
  if (inLen === 0 || outLen === 0) {
    return undefined;
  }
  const uInX = (previous.x - vertex.x) / inLen;
  const uInY = (previous.y - vertex.y) / inLen;
  const uOutX = (next.x - vertex.x) / outLen;
  const uOutY = (next.y - vertex.y) / outLen;
  const sinHalf = Math.hypot(uInX - uOutX, uInY - uOutY) / 2;
  const bisX = -(uInX + uOutX);
  const bisY = -(uInY + uOutY);
  const bisLen = Math.hypot(bisX, bisY);
  if (sinHalf <= 0 || bisLen <= 1e-9 || 1 / sinHalf > MITER_LIMIT) {
    return undefined;
  }
  const miter = halfStroke / sinHalf;
  const tipX = vertex.x + (bisX / bisLen) * miter;
  const tipY = vertex.y + (bisY / bisLen) * miter;
  return {
    xMin: Math.min(vertex.x, tipX),
    xMax: Math.max(vertex.x, tipX),
    yMin: Math.min(vertex.y, tipY),
    yMax: Math.max(vertex.y, tipY),
  };
}

function _getPolylineBoxes(
  points: readonly MaterialPoint[],
  halfStroke: number,
): StockObstacleBox[] {
  const segments = points.slice(0, -1).map((start, index) => {
    return _getSegmentBox(start, points[index + 1], halfStroke);
  });
  const miters = points.slice(1, -1).flatMap((vertex, index) => {
    const join = _getMiterJoin(
      points[index],
      vertex,
      points[index + 2],
      halfStroke,
    );
    return join ? [join] : [];
  });
  return [...segments, ...miters];
}

/** Returns static route-swatch boxes beside the top route captions. */
export function getMaterialSwatchObstacles(): StockObstacleBox[] {
  return [
    { xMin: 27, xMax: 37, yMin: 110, yMax: 120 },
    { xMin: 362, xMax: 372, yMin: 110, yMax: 120 },
    { xMin: 712, xMax: 722, yMin: 60, yMax: 70 },
    { xMin: 712, xMax: 722, yMin: 150, yMax: 160 },
    { xMin: 32, xMax: 42, yMin: 160, yMax: 170 },
  ];
}

function _getReturnedDetailObstacles(
  assemblyShape: Input["assemblyShape"],
  emp: number,
): StockObstacleBox[] {
  if (assemblyShape === "appliance") {
    return [
      {
        xMin: 185 - 6 - MATERIAL_UNIT_HALF_STROKE,
        xMax: 185 + 6 + MATERIAL_UNIT_HALF_STROKE,
        yMin: 325 - 6 - MATERIAL_UNIT_HALF_STROKE,
        yMax: 325 + 6 + MATERIAL_UNIT_HALF_STROKE,
      },
    ];
  }
  return [
    { xMin: 65 - emp, xMax: 65 + emp, yMin: 335, yMax: 343 },
    { xMin: 305 - emp, xMax: 305 + emp, yMin: 335, yMax: 343 },
  ];
}

function _getOpenTrayBoxes(
  left: number,
  top: number,
  right: number,
  bottom: number,
  halfStroke: number,
): StockObstacleBox[] {
  return _getPolylineBoxes(
    [
      { x: left, y: top },
      { x: left, y: bottom },
      { x: right, y: bottom },
      { x: right, y: top },
    ],
    halfStroke,
  );
}

/** Returns stroked wall segments for the returned shell, detail, and bins. */
export function getMaterialShellAndBinObstacles(
  input: Readonly<Input>,
  metrics: Readonly<MaterialThemeMetrics>,
  lidOpen: number,
): StockObstacleBox[] {
  const emp = metrics.emphasisHalf;
  const def = metrics.defaultHalf;
  const lid = _getSegmentBox(
    { x: 50, y: 290 },
    { x: 320 + (50 - 320) * lidOpen, y: 290 + (240 - 290) * lidOpen },
    emp,
  );
  return [
    ..._getOpenTrayBoxes(50, 290, 320, 335, emp),
    lid,
    ..._getReturnedDetailObstacles(input.assemblyShape, emp),
    ..._getOpenTrayBoxes(740, 290, 930, 335, def),
    ..._getOpenTrayBoxes(740, 355, 930, 400, def),
  ];
}

/** Returns the four stroked border bars of the revealed output shell. */
export function getMaterialOutputShellBorders(
  metrics: Readonly<MaterialThemeMetrics>,
): StockObstacleBox[] {
  const emp = metrics.emphasisHalf;
  return [
    { xMin: 408 - emp, xMax: 713 + emp, yMin: 288 - emp, yMax: 288 + emp },
    { xMin: 408 - emp, xMax: 713 + emp, yMin: 336 - emp, yMax: 336 + emp },
    { xMin: 408 - emp, xMax: 408 + emp, yMin: 288 - emp, yMax: 336 + emp },
    { xMin: 713 - emp, xMax: 713 + emp, yMin: 288 - emp, yMax: 336 + emp },
  ];
}

/** Returns stroked head, body, arm, and hand boxes for the operator at pose. */
export function getMaterialOperatorObstacles(
  pose: Readonly<MaterialFramePose>,
  metrics: Readonly<MaterialThemeMetrics>,
): StockObstacleBox[] {
  const cx = pose.operatorX + 12;
  const cy = pose.operatorY;
  const def = metrics.defaultHalf;
  return [
    {
      xMin: cx - 6 - def,
      xMax: cx + 6 + def,
      yMin: cy - 41 - 6 - def,
      yMax: cy - 41 + 6 + def,
    },
    ..._getPolylineBoxes(
      [
        { x: cx, y: cy - 35 },
        { x: cx, y: cy - 17 },
        { x: cx - 7, y: cy - 7 },
      ],
      def,
    ),
    _getSegmentBox({ x: cx, y: cy - 17 }, { x: cx + 7, y: cy - 7 }, def),
    ..._getPolylineBoxes(
      [
        { x: cx, y: cy - 29 },
        { x: cx + 8, y: cy - 19 },
        { x: cx, y: cy },
      ],
      def,
    ),
    { xMin: cx - 3, xMax: cx + 3, yMin: cy - 3, yMax: cy + 3 },
  ];
}

/** Returns outer stroked box for one numbered part square. */
export function getMaterialPartBox(point: MaterialPoint): StockObstacleBox {
  const unit = MATERIAL_UNIT_HALF_STROKE;
  return {
    xMin: point.x - unit,
    xMax: point.x + 24 + unit,
    yMin: point.y - unit,
    yMax: point.y + 24 + unit,
  };
}
