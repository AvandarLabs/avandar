import { REJECT_UNIT_HALF_STROKE } from "../RejectAndReplaceTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../RejectAndReplace.schema";
import type {
  RejectFramePose,
  RejectThemeMetrics,
} from "../RejectAndReplaceTextGeometry";

const CENTRAL_SLOT_BOX: StockObstacleBox = {
  xMin: 312 - REJECT_UNIT_HALF_STROKE,
  xMax: 648 + REJECT_UNIT_HALF_STROKE,
  yMin: 202 - REJECT_UNIT_HALF_STROKE,
  yMax: 522 + REJECT_UNIT_HALF_STROKE,
};

const STRIKE_INV_ROOT_FIVE = 1 / Math.sqrt(5);

/** Returns the outer stroked box of an option panel at `(centerX, width)`. */
export function getRejectOptionPanelBox(
  centerX: number,
  width: number,
): StockObstacleBox {
  const halfWidth = width / 2;
  return {
    xMin: centerX - halfWidth - REJECT_UNIT_HALF_STROKE,
    xMax: centerX + halfWidth + REJECT_UNIT_HALF_STROKE,
    yMin: 210 - REJECT_UNIT_HALF_STROKE,
    yMax: 514 + REJECT_UNIT_HALF_STROKE,
  };
}

function _getCriterionLinkBoxes(
  metrics: Readonly<RejectThemeMetrics>,
): StockObstacleBox[] {
  const { edgeHalf, edgeCapOutset } = metrics;
  return [
    {
      xMin: 480 - edgeHalf,
      xMax: 480 + edgeHalf,
      yMin: 145 - edgeCapOutset,
      yMax: 176 + edgeHalf,
    },
    {
      xMin: 480 - edgeHalf,
      xMax: 674 + edgeHalf,
      yMin: 176 - edgeHalf,
      yMax: 176 + edgeHalf,
    },
    {
      xMin: 674 - edgeHalf,
      xMax: 674 + edgeHalf,
      yMin: 176 - edgeHalf,
      yMax: 444 + edgeHalf,
    },
    {
      xMin: 624 - edgeCapOutset,
      xMax: 674 + edgeHalf,
      yMin: 444 - edgeHalf,
      yMax: 444 + edgeHalf,
    },
  ];
}

/** Collects central slot, option panels, and criterion link boxes at `pose`. */
export function getRejectCriterionObstaclesForPose(
  input: Readonly<Input>,
  pose: Readonly<RejectFramePose>,
  metrics: Readonly<RejectThemeMetrics>,
): StockObstacleBox[] {
  return [
    ...(pose.centralSlotVisible ? [CENTRAL_SLOT_BOX] : []),
    ...(input.showCriterionLink && pose.linkVisible
      ? _getCriterionLinkBoxes(metrics)
      : []),
    ...(pose.rejectedVisible
      ? [getRejectOptionPanelBox(pose.rejectedX, pose.rejectedWidth)]
      : []),
    ...(pose.replacementVisible
      ? [getRejectOptionPanelBox(pose.replacementX, 320)]
      : []),
  ];
}

function _getRejectedMarkBoxes(
  centerX: number,
  rejectionMark: Input["rejectionMark"],
  emphasisHalf: number,
): StockObstacleBox[] {
  if (rejectionMark === "cross") {
    const diagonalOutset = emphasisHalf / Math.SQRT2;
    return [
      {
        xMin: centerX - 9 - diagonalOutset,
        xMax: centerX + 9 + diagonalOutset,
        yMin: 277 - diagonalOutset,
        yMax: 295 + diagonalOutset,
      },
    ];
  }
  const strikeHalfX = emphasisHalf * STRIKE_INV_ROOT_FIVE;
  const strikeHalfY = 2 * emphasisHalf * STRIKE_INV_ROOT_FIVE;
  return [
    {
      xMin: centerX - 12 - strikeHalfX,
      xMax: centerX + 12 + strikeHalfX,
      yMin: 280 - strikeHalfY,
      yMax: 292 + strikeHalfY,
    },
  ];
}

/** Collects local selection marker obstacles centered on `centerX`. */
export function getRejectMarkerBoxesForPose(
  input: Readonly<Input>,
  pose: Readonly<RejectFramePose>,
  metrics: Readonly<RejectThemeMetrics>,
  isReplacement: boolean,
  centerX: number,
): StockObstacleBox[] {
  const { defaultHalf, emphasisHalf } = metrics;
  const circleBox: StockObstacleBox = {
    xMin: centerX - 9 - defaultHalf,
    xMax: centerX + 9 + defaultHalf,
    yMin: 277 - defaultHalf,
    yMax: 295 + defaultHalf,
  };
  if (isReplacement) {
    return pose.replacementBracketVisible
      ? [
          circleBox,
          {
            xMin: centerX - 30 - defaultHalf,
            xMax: centerX - 22,
            yMin: 274 - defaultHalf,
            yMax: 299 + defaultHalf,
          },
          {
            xMin: centerX + 22,
            xMax: centerX + 30 + defaultHalf,
            yMin: 274 - defaultHalf,
            yMax: 299 + defaultHalf,
          },
        ]
      : [circleBox];
  }
  return pose.rejectedMarkVisible
    ? [
        circleBox,
        ..._getRejectedMarkBoxes(centerX, input.rejectionMark, emphasisHalf),
      ]
    : [circleBox];
}
