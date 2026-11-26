import {
  CONTOUR_UNIT_HALF_STROKE,
  getContourPolylineBoxes,
  type ContourFramePose,
  type ContourThemeMetrics,
} from "../ContourSedimentRetentionTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ContourSedimentRetention.schema";

const SLOPE_TOP_LEFT_X = 80;
const SLOPE_TOP_LEFT_Y = 200;
const SLOPE_BEND_X = 750;
const SLOPE_BEND_Y = 380;
const SLOPE_DX = SLOPE_BEND_X - SLOPE_TOP_LEFT_X;
const SLOPE_DY = SLOPE_BEND_Y - SLOPE_TOP_LEFT_Y;
const SLOPE_LENGTH = Math.hypot(SLOPE_DX, SLOPE_DY);
const SLOPE_STRIP_COUNT = 24;

function _getSlopeGroundBoxes(defaultHalf: number): StockObstacleBox[] {
  const polygonEdges = getContourPolylineBoxes({
    points: [
      { x: SLOPE_TOP_LEFT_X, y: SLOPE_TOP_LEFT_Y },
      { x: SLOPE_BEND_X, y: SLOPE_BEND_Y },
      { x: 910, y: 380 },
      { x: 910, y: 415 },
      { x: 80, y: 415 },
    ],
    halfStroke: defaultHalf,
    closed: true,
  });
  const baseSlab: StockObstacleBox = {
    xMin: 80 - defaultHalf,
    xMax: 910 + defaultHalf,
    yMin: 380 - defaultHalf,
    yMax: 415 + defaultHalf,
  };
  const step = SLOPE_DX / SLOPE_STRIP_COUNT;
  const verticalStrokePad = (defaultHalf * SLOPE_LENGTH) / SLOPE_DX;
  const slopeStrips = Array.from(
    { length: SLOPE_STRIP_COUNT },
    (_unused, index) => {
      const left = SLOPE_TOP_LEFT_X + index * step;
      const topAtLeft =
        SLOPE_TOP_LEFT_Y + ((left - SLOPE_TOP_LEFT_X) / SLOPE_DX) * SLOPE_DY;
      return {
        xMin: left,
        xMax: left + step,
        yMin: topAtLeft - verticalStrokePad,
        yMax: 415 + defaultHalf,
      };
    },
  );
  return [baseSlab, ...slopeStrips, ...polygonEdges];
}

function _getSlopeExitBoxes(
  input: Readonly<Input>,
  defaultHalf: number,
): StockObstacleBox[] {
  const dashedExitLine: StockObstacleBox = {
    xMin: 750 - CONTOUR_UNIT_HALF_STROKE,
    xMax: 750 + CONTOUR_UNIT_HALF_STROKE,
    yMin: 280,
    yMax: 420,
  };
  const arrowUpper = getContourPolylineBoxes({
    points: [
      { x: 730, y: 355 },
      { x: 775, y: 355 },
      { x: 767, y: 348 },
    ],
    halfStroke: defaultHalf,
  });
  const arrowLower = getContourPolylineBoxes({
    points: [
      { x: 775, y: 355 },
      { x: 767, y: 362 },
    ],
    halfStroke: defaultHalf,
  });
  const tray = input.showExportTray
    ? getContourPolylineBoxes({
        points: [
          { x: 765, y: 360 },
          { x: 765, y: 395 },
          { x: 910, y: 395 },
          { x: 910, y: 360 },
        ],
        halfStroke: defaultHalf,
      })
    : [];
  return [dashedExitLine, ...arrowUpper, ...arrowLower, ...tray];
}

function _getTreatmentDetailBoxes(
  kind: Input["intervention"]["kind"],
  x: number,
  y: number,
  metrics: Readonly<ContourThemeMetrics>,
): StockObstacleBox[] {
  if (kind !== "vegetated-strip") {
    return [
      {
        xMin: x,
        xMax: x + 24,
        yMin: y + 20 - metrics.defaultHalf,
        yMax: y + 20 + metrics.defaultHalf,
      },
      {
        xMin: x,
        xMax: x + 24,
        yMin: y + 43 - metrics.defaultHalf,
        yMax: y + 43 + metrics.defaultHalf,
      },
    ];
  }
  const stemSegments = [
    [
      { x: x + 12, y: y + 55 },
      { x: x + 12, y: y - 14 },
    ],
    [
      { x: x + 12, y: y + 10 },
      { x: x - 4, y: y - 10 },
    ],
    [
      { x: x + 12, y: y + 28 },
      { x: x + 32, y: y + 8 },
    ],
  ] as const;
  return stemSegments.flatMap((points) => {
    return getContourPolylineBoxes({
      points,
      halfStroke: metrics.emphasisHalf,
    });
  });
}

function _getStewardBoxes(
  x: number,
  y: number,
  metrics: Readonly<ContourThemeMetrics>,
): StockObstacleBox[] {
  const headRadius = 8 + metrics.defaultHalf;
  const stewardHead: StockObstacleBox = {
    xMin: x - 35 - headRadius,
    xMax: x - 35 + headRadius,
    yMin: y - 30 - headRadius,
    yMax: y - 30 + headRadius,
  };
  const bodyPolylines = [
    [
      { x: x - 35, y: y - 22 },
      { x: x - 35, y: y + 8 },
      { x: x - 45, y: y + 28 },
    ],
    [
      { x: x - 35, y: y + 8 },
      { x: x - 25, y: y + 28 },
    ],
    [
      { x: x - 35, y: y - 10 },
      { x: x - 18, y: y + 12 },
      { x, y: y + 12 },
    ],
  ] as const;
  const bodyBoxes = bodyPolylines.flatMap((points) => {
    return getContourPolylineBoxes({
      points,
      halfStroke: metrics.emphasisHalf,
    });
  });
  return [
    stewardHead,
    ...bodyBoxes,
    { xMin: x - 3, xMax: x + 3, yMin: y + 9, yMax: y + 15 },
  ];
}

function _getRibbonBoxes(
  input: Readonly<Input>,
  pose: Readonly<ContourFramePose>,
): StockObstacleBox[] {
  const { mobilizedKg, retainedKg } = input.sediment;
  const retainedWidth = (160 * retainedKg) / mobilizedKg;
  const exportedWidth = (130 * (mobilizedKg - retainedKg)) / mobilizedKg;
  const retained: StockObstacleBox[] =
    retainedWidth > 0
      ? [
          {
            xMin: pose.retainedX,
            xMax: pose.retainedX + retainedWidth,
            yMin: pose.retainedY,
            yMax: pose.retainedY + pose.ribbonHeight,
          },
        ]
      : [];
  const exported: StockObstacleBox[] =
    exportedWidth > 0
      ? [
          {
            xMin: pose.exportedX,
            xMax: pose.exportedX + exportedWidth,
            yMin: pose.exportedY,
            yMax: pose.exportedY + pose.ribbonHeight,
          },
        ]
      : [];
  return [...retained, ...exported];
}

/** Collects all static and per-pose graphical obstacles across 180 frames. */
export function getContourObstacleBoxes(
  input: Readonly<Input>,
  timeline: readonly ContourFramePose[],
  metrics: Readonly<ContourThemeMetrics>,
): StockObstacleBox[] {
  const unitHalf = CONTOUR_UNIT_HALF_STROKE;
  const staticBoxes = [
    ..._getSlopeGroundBoxes(metrics.defaultHalf),
    ..._getSlopeExitBoxes(input, metrics.defaultHalf),
  ];
  const dynamicBoxes = timeline.flatMap((pose) => {
    const barrierBox: StockObstacleBox = {
      xMin: pose.treatmentX - unitHalf,
      xMax: pose.treatmentX + 24 + unitHalf,
      yMin: pose.treatmentY - unitHalf,
      yMax: pose.treatmentY + 65 + unitHalf,
    };
    return [
      barrierBox,
      ..._getTreatmentDetailBoxes(
        input.intervention.kind,
        pose.treatmentX,
        pose.treatmentY,
        metrics,
      ),
      ..._getStewardBoxes(pose.treatmentX, pose.treatmentY, metrics),
      ..._getRibbonBoxes(input, pose),
    ];
  });
  return [...staticBoxes, ...dynamicBoxes];
}
