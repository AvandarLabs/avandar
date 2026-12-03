import {
  MATERIAL_UNIT_HALF_STROKE,
  type MaterialFramePose,
  type MaterialPoint,
  type MaterialThemeMetrics,
} from "../ComponentMaterialReturnTextGeometry";
import {
  getMaterialPolylineObstacles,
  getMaterialSegmentBox,
} from "./getMaterialPolylineObstacles";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ComponentMaterialReturn.schema";

/** Obstacle box tagged with rough-geometry and motion-curve provenance. */
export type MaterialObstacle = StockObstacleBox &
  Readonly<{
    kind: "box" | "shape" | "static";
    motion?: "reveal" | "travel";
  }>;

function _tag(
  box: StockObstacleBox,
  kind: MaterialObstacle["kind"],
  motion?: "reveal" | "travel",
): MaterialObstacle {
  return motion ? { ...box, kind, motion } : { ...box, kind };
}

function _tagPolyline(
  points: readonly MaterialPoint[],
  halfStroke: number,
  motion?: "reveal" | "travel",
): MaterialObstacle[] {
  return getMaterialPolylineObstacles(points, halfStroke).map((box) => {
    return _tag(box, "shape", motion);
  });
}

function _getReturnedDetailObstacles(
  assemblyShape: Input["assemblyShape"],
  emphasisHalf: number,
): MaterialObstacle[] {
  if (assemblyShape === "appliance") {
    return [
      _tag(
        {
          xMin: 185 - 6 - MATERIAL_UNIT_HALF_STROKE,
          xMax: 185 + 6 + MATERIAL_UNIT_HALF_STROKE,
          yMin: 325 - 6 - MATERIAL_UNIT_HALF_STROKE,
          yMax: 325 + 6 + MATERIAL_UNIT_HALF_STROKE,
        },
        "shape",
      ),
    ];
  }
  return [
    _tag(
      {
        xMin: 65 - emphasisHalf,
        xMax: 65 + emphasisHalf,
        yMin: 335,
        yMax: 343,
      },
      "shape",
    ),
    _tag(
      {
        xMin: 305 - emphasisHalf,
        xMax: 305 + emphasisHalf,
        yMin: 335,
        yMax: 343,
      },
      "shape",
    ),
  ];
}

function _getOpenTrayBoxes(
  left: number,
  top: number,
  right: number,
  bottom: number,
  halfStroke: number,
): MaterialObstacle[] {
  return _tagPolyline(
    [
      { x: left, y: top },
      { x: left, y: bottom },
      { x: right, y: bottom },
      { x: right, y: top },
    ],
    halfStroke,
  );
}

function _getOperatorLimbs(
  centerX: number,
  centerY: number,
  defaultHalf: number,
): MaterialObstacle[] {
  return [
    ..._tagPolyline(
      [
        { x: centerX, y: centerY - 35 },
        { x: centerX, y: centerY - 17 },
        { x: centerX - 7, y: centerY - 7 },
      ],
      defaultHalf,
      "travel",
    ),
    _tag(
      getMaterialSegmentBox(
        { x: centerX, y: centerY - 17 },
        { x: centerX + 7, y: centerY - 7 },
        defaultHalf,
      ),
      "shape",
      "travel",
    ),
    ..._tagPolyline(
      [
        { x: centerX, y: centerY - 29 },
        { x: centerX + 8, y: centerY - 19 },
        { x: centerX, y: centerY },
      ],
      defaultHalf,
      "travel",
    ),
  ];
}

/** Returns static route-swatch boxes beside the top route captions. */
export function getMaterialSwatchObstacles(): MaterialObstacle[] {
  return [
    _tag({ xMin: 27, xMax: 37, yMin: 110, yMax: 120 }, "static"),
    _tag({ xMin: 362, xMax: 372, yMin: 110, yMax: 120 }, "static"),
    _tag({ xMin: 712, xMax: 722, yMin: 60, yMax: 70 }, "static"),
    _tag({ xMin: 712, xMax: 722, yMin: 150, yMax: 160 }, "static"),
    _tag({ xMin: 32, xMax: 42, yMin: 160, yMax: 170 }, "static"),
  ];
}

/** Returns stroked wall segments for the returned shell, detail, and bins. */
export function getMaterialShellAndBinObstacles(
  input: Readonly<Input>,
  metrics: Readonly<MaterialThemeMetrics>,
  lidOpen: number,
): MaterialObstacle[] {
  const emphasisHalf = metrics.emphasisHalf;
  const defaultHalf = metrics.defaultHalf;
  const lid = _tag(
    getMaterialSegmentBox(
      { x: 50, y: 290 },
      { x: 320 + (50 - 320) * lidOpen, y: 290 + (240 - 290) * lidOpen },
      emphasisHalf,
    ),
    "shape",
    "reveal",
  );
  return [
    ..._getOpenTrayBoxes(50, 290, 320, 335, emphasisHalf),
    lid,
    ..._getReturnedDetailObstacles(input.assemblyShape, emphasisHalf),
    ..._getOpenTrayBoxes(740, 290, 930, 335, defaultHalf),
    ..._getOpenTrayBoxes(740, 355, 930, 400, defaultHalf),
  ];
}

/** Returns the four stroked border bars of the revealed output shell. */
export function getMaterialOutputShellBorders(
  metrics: Readonly<MaterialThemeMetrics>,
): MaterialObstacle[] {
  const emphasisHalf = metrics.emphasisHalf;
  const bars: readonly StockObstacleBox[] = [
    {
      xMin: 408 - emphasisHalf,
      xMax: 713 + emphasisHalf,
      yMin: 288 - emphasisHalf,
      yMax: 288 + emphasisHalf,
    },
    {
      xMin: 408 - emphasisHalf,
      xMax: 713 + emphasisHalf,
      yMin: 336 - emphasisHalf,
      yMax: 336 + emphasisHalf,
    },
    {
      xMin: 408 - emphasisHalf,
      xMax: 408 + emphasisHalf,
      yMin: 288 - emphasisHalf,
      yMax: 336 + emphasisHalf,
    },
    {
      xMin: 713 - emphasisHalf,
      xMax: 713 + emphasisHalf,
      yMin: 288 - emphasisHalf,
      yMax: 336 + emphasisHalf,
    },
  ];
  return bars.map((bar) => {
    return _tag(bar, "box", "reveal");
  });
}

/** Returns stroked head, body, arm, and hand boxes for the operator at pose. */
export function getMaterialOperatorObstacles(
  pose: Readonly<MaterialFramePose>,
  metrics: Readonly<MaterialThemeMetrics>,
): MaterialObstacle[] {
  const centerX = pose.operatorX + 12;
  const centerY = pose.operatorY;
  const defaultHalf = metrics.defaultHalf;
  const head = _tag(
    {
      xMin: centerX - 6 - defaultHalf,
      xMax: centerX + 6 + defaultHalf,
      yMin: centerY - 47 - defaultHalf,
      yMax: centerY - 35 + defaultHalf,
    },
    "shape",
    "travel",
  );
  const hand = _tag(
    {
      xMin: centerX - 3,
      xMax: centerX + 3,
      yMin: centerY - 3,
      yMax: centerY + 3,
    },
    "static",
    "travel",
  );
  return [head, ..._getOperatorLimbs(centerX, centerY, defaultHalf), hand];
}

/** Returns outer stroked box for one numbered part square. */
export function getMaterialPartBox(point: MaterialPoint): MaterialObstacle {
  const unit = MATERIAL_UNIT_HALF_STROKE;
  return _tag(
    {
      xMin: point.x - unit,
      xMax: point.x + 24 + unit,
      yMin: point.y - unit,
      yMax: point.y + 24 + unit,
    },
    "box",
    "travel",
  );
}
