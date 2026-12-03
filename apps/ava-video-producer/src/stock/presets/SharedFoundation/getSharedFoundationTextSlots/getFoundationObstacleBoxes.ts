import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import type { StockTextRectangle } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type {
  FoundationFramePose,
  FoundationThemeMetrics,
} from "../SharedFoundationTextGeometry";

function _getSupportBoxes(
  pose: Readonly<FoundationFramePose>,
  metrics: Readonly<FoundationThemeMetrics>,
  shiftY: number,
): StockObstacleBox[] {
  if (!pose.supportVisible) {
    return [];
  }
  const half = metrics.supportStrokeHalf;
  return [260, 700].map((centerX) => {
    return {
      xMin: centerX - half,
      xMax: centerX + half,
      yMin: 330 - shiftY,
      yMax: pose.supportEndY - shiftY,
    };
  });
}

function _getGroundBox(
  pose: Readonly<FoundationFramePose>,
  metrics: Readonly<FoundationThemeMetrics>,
): StockObstacleBox[] {
  if (!pose.groundVisible) {
    return [];
  }
  const half = metrics.groundStrokeHalf;
  return [
    {
      xMin: 80,
      xMax: 880,
      yMin: 550 - half,
      yMax: 550 + half,
    },
  ];
}

/** Collects moving approach, support, and foundation obstacles for top copy. */
export function getConnectorObstaclesForPose(
  pose: Readonly<FoundationFramePose>,
  metrics: Readonly<FoundationThemeMetrics>,
): StockObstacleBox[] {
  const half = metrics.approachStrokeHalf;
  const approachBoxes = [0, 1].flatMap((index) => {
    if (!pose.approachVisible[index]) {
      return [];
    }
    const leftX = 80 + index * 440;
    const offsetY = pose.approachOffsetY[index];
    return [
      {
        xMin: leftX - half,
        xMax: leftX + 360 + half,
        yMin: 180 + offsetY - half,
        yMax: 370 + offsetY + half,
      },
    ];
  });
  return [
    ...approachBoxes,
    ..._getSupportBoxes(pose, metrics, 0),
    ...(pose.foundationVisible
      ? [{ xMin: 80, xMax: 880, yMin: 390, yMax: 550 }]
      : []),
    ..._getGroundBox(pose, metrics),
  ];
}

/** Collects supports shifted into one approach's local coordinate system. */
export function getApproachLocalObstaclesForPose(
  index: number,
  pose: Readonly<FoundationFramePose>,
  metrics: Readonly<FoundationThemeMetrics>,
): StockObstacleBox[] {
  const offsetY = pose.approachOffsetY[index];
  return [
    ..._getSupportBoxes(pose, metrics, offsetY),
    ...(pose.foundationVisible
      ? [
          {
            xMin: 80,
            xMax: 880,
            yMin: 390 - offsetY,
            yMax: 550 - offsetY,
          },
        ]
      : []),
  ];
}

/** Collects ground-line and support obstacles for foundation copy slots. */
export function getFoundationObstaclesForPose(
  pose: Readonly<FoundationFramePose>,
  metrics: Readonly<FoundationThemeMetrics>,
): StockObstacleBox[] {
  return [
    ..._getSupportBoxes(pose, metrics, 0),
    ..._getGroundBox(pose, metrics),
  ];
}

/** Computes the intersected inner card bounds for one lifted approach. */
export function getApproachCardBounds(
  index: number,
  timeline: readonly FoundationFramePose[],
  metrics: Readonly<FoundationThemeMetrics>,
): StockTextRectangle {
  const leftX = 80 + index * 440;
  const half = metrics.approachStrokeHalf;
  const initial: StockTextRectangle = {
    x: leftX + half,
    y: 180 + half,
    width: Math.max(0.01, 360 - half * 2),
    height: Math.max(0.01, 190 - half * 2),
  };
  return timeline
    .filter((pose) => {
      return pose.approachVisible[index];
    })
    .reduce<StockTextRectangle>((current, pose) => {
      return getIntersectedStockBounds(current, {
        x: STOCK_TEXT_CANVAS.x,
        y: STOCK_TEXT_CANVAS.y - pose.approachOffsetY[index],
        width: STOCK_TEXT_CANVAS.width,
        height: STOCK_TEXT_CANVAS.height,
      });
    }, initial);
}
