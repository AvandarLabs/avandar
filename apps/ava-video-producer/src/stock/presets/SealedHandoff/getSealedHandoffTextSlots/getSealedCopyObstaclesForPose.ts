import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { SealedFramePose } from "../SealedHandoffTextGeometry";

const STROKE_HALF = 0.5;
const FLAP_HALF_SPAN = 268;
const TRAY_DX = 14;
const TRAY_DY = 16;
const TRAY_LENGTH = Math.hypot(TRAY_DX, TRAY_DY);
const TRAY_MITER_X = (STROKE_HALF * (TRAY_DX + TRAY_LENGTH)) / TRAY_DY;

const ARRIVAL_TRAY_BOX: StockObstacleBox = {
  xMin: 308 - TRAY_MITER_X,
  xMax: 908 + TRAY_MITER_X,
  yMin: 510 - STROKE_HALF,
  yMax: 526 + STROKE_HALF,
};

function _getDownwardFlapObstacle(
  pose: Readonly<SealedFramePose>,
  bandTopY: number,
): StockObstacleBox[] {
  const drop = pose.lowerTipY - 266;
  if (drop <= 0) {
    return [];
  }
  const edgeLength = Math.hypot(FLAP_HALF_SPAN, drop);
  const tipBottomY =
    pose.envelopeY +
    pose.lowerTipY +
    (STROKE_HALF * edgeLength) / FLAP_HALF_SPAN;
  const baseTopY = pose.envelopeY + 266 - STROKE_HALF;
  if (bandTopY >= tipBottomY) {
    return [
      {
        xMin: pose.envelopeX - STROKE_HALF,
        xMax: pose.envelopeX + 536 + STROKE_HALF,
        yMin: baseTopY,
        yMax: tipBottomY,
      },
    ];
  }
  const sliceY = Math.max(pose.envelopeY + 266, bandTopY);
  const strokeHorizontal = (STROKE_HALF * edgeLength) / drop;
  const halfWidth = Math.min(
    FLAP_HALF_SPAN + STROKE_HALF,
    Math.max(
      0,
      ((pose.envelopeY + pose.lowerTipY - sliceY) / drop) * FLAP_HALF_SPAN,
    ) + strokeHorizontal,
  );
  return [
    {
      xMin: pose.envelopeX + FLAP_HALF_SPAN - halfWidth,
      xMax: pose.envelopeX + FLAP_HALF_SPAN + halfWidth,
      yMin: baseTopY,
      yMax: tipBottomY,
    },
  ];
}

function _getUpwardFlapObstacle(
  envelopeX: number,
  envelopeY: number,
  localTipY: number,
  bandBottomY: number,
): StockObstacleBox[] {
  const rise = -localTipY;
  if (rise <= 0) {
    return [];
  }
  const edgeLength = Math.hypot(FLAP_HALF_SPAN, rise);
  const tipTopY =
    envelopeY + localTipY - (STROKE_HALF * edgeLength) / FLAP_HALF_SPAN;
  const baseBottomY = envelopeY + STROKE_HALF;
  if (bandBottomY <= tipTopY) {
    return [
      {
        xMin: envelopeX - STROKE_HALF,
        xMax: envelopeX + 536 + STROKE_HALF,
        yMin: tipTopY,
        yMax: baseBottomY,
      },
    ];
  }
  const sliceY = Math.min(envelopeY, bandBottomY);
  const strokeHorizontal = (STROKE_HALF * edgeLength) / rise;
  const halfWidth = Math.min(
    FLAP_HALF_SPAN + STROKE_HALF,
    Math.max(0, ((sliceY - (envelopeY + localTipY)) / rise) * FLAP_HALF_SPAN) +
      strokeHorizontal,
  );
  return [
    {
      xMin: envelopeX + FLAP_HALF_SPAN - halfWidth,
      xMax: envelopeX + FLAP_HALF_SPAN + halfWidth,
      yMin: tipTopY,
      yMax: baseBottomY,
    },
  ];
}

function _getBandVerticalExtent(
  bands: readonly StockSlotLineBox[],
): Readonly<{ topY: number; bottomY: number }> {
  if (bands.length === 0) {
    return { topY: 0, bottomY: 0 };
  }
  return {
    topY: Math.min(
      ...bands.map((band) => {
        return band.yMin;
      }),
    ),
    bottomY: Math.max(
      ...bands.map((band) => {
        return band.yMax;
      }),
    ),
  };
}

/** Collects tray, envelope, brief paper, and flap obstacles for copy slots. */
export function getSealedCopyObstaclesForPose(
  pose: Readonly<SealedFramePose>,
  bands: readonly StockSlotLineBox[],
): StockObstacleBox[] {
  const { topY, bottomY } = _getBandVerticalExtent(bands);
  return [
    ARRIVAL_TRAY_BOX,
    {
      xMin: pose.envelopeX - STROKE_HALF,
      xMax: pose.envelopeX + 536 + STROKE_HALF,
      yMin: pose.envelopeY - STROKE_HALF,
      yMax: pose.envelopeY + 266 + STROKE_HALF,
    },
    {
      xMin: pose.envelopeX + 24 - STROKE_HALF,
      xMax: pose.envelopeX + 512 + STROKE_HALF,
      yMin: pose.envelopeY + pose.briefPaperY - STROKE_HALF,
      yMax: pose.envelopeY + pose.briefPaperY + 246 + STROKE_HALF,
    },
    ..._getUpwardFlapObstacle(pose.envelopeX, pose.envelopeY, -84, bottomY),
    ...(pose.showFinalFlap
      ? _getUpwardFlapObstacle(
          pose.envelopeX,
          pose.envelopeY,
          pose.finalFlapTipY,
          bottomY,
        )
      : []),
    ..._getDownwardFlapObstacle(pose, topY),
  ];
}
