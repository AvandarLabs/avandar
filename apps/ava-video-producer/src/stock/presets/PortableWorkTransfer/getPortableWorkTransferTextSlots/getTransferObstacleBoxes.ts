import {
  TRANSFER_UNIT_HALF_STROKE,
  type TransferFramePose,
  type TransferThemeMetrics,
} from "../PortableWorkTransferTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../PortableWorkTransfer.schema";

type TransferObstacleOptions = {
  input: Input;
  timeline: readonly TransferFramePose[];
  metrics: Readonly<TransferThemeMetrics>;
  isSlotVisible: (pose: Readonly<TransferFramePose>) => boolean;
  includeFolioAndCopies: boolean;
  includeOwner: boolean;
};

/** Returns the exact stroked bounding box of one artifact's kind glyph. */
export function getArtifactIconBox(
  kind: Input["artifacts"][number]["kind"],
  cardX: number,
  cardY: number,
): StockObstacleBox {
  if (kind === "chart") {
    return {
      xMin: cardX + 8 - TRANSFER_UNIT_HALF_STROKE,
      xMax: cardX + 22 + TRANSFER_UNIT_HALF_STROKE,
      yMin: cardY + 6,
      yMax: cardY + 30,
    };
  }
  if (kind === "sheet") {
    return {
      xMin: cardX + 8 - TRANSFER_UNIT_HALF_STROKE,
      xMax: cardX + 28 + TRANSFER_UNIT_HALF_STROKE,
      yMin: cardY + 10 - TRANSFER_UNIT_HALF_STROKE,
      yMax: cardY + 32 + TRANSFER_UNIT_HALF_STROKE,
    };
  }
  return {
    xMin: cardX + 8,
    xMax: cardX + 28,
    yMin: cardY + 10 - TRANSFER_UNIT_HALF_STROKE,
    yMax: cardY + 26 + TRANSFER_UNIT_HALF_STROKE,
  };
}

function _getBenchBoxes(heavyHalf: number): StockObstacleBox[] {
  return [
    { xMin: 36, xMax: 310, yMin: 550 - heavyHalf, yMax: 550 + heavyHalf },
    { xMin: 45 - heavyHalf, xMax: 45 + heavyHalf, yMin: 550, yMax: 562 },
    { xMin: 300 - heavyHalf, xMax: 300 + heavyHalf, yMin: 550, yMax: 562 },
    { xMin: 330, xMax: 920, yMin: 550 - heavyHalf, yMax: 550 + heavyHalf },
    { xMin: 340 - heavyHalf, xMax: 340 + heavyHalf, yMin: 550, yMax: 562 },
    { xMin: 910 - heavyHalf, xMax: 910 + heavyHalf, yMin: 550, yMax: 562 },
  ];
}

function _getOriginalCardBoxes(input: Readonly<Input>): StockObstacleBox[] {
  return input.artifacts.map((_artifact, index) => {
    const rowY = 210 + index * 86;
    return {
      xMin: 50 - TRANSFER_UNIT_HALF_STROKE,
      xMax: 290 + TRANSFER_UNIT_HALF_STROKE,
      yMin: rowY - TRANSFER_UNIT_HALF_STROKE,
      yMax: rowY + 80 + TRANSFER_UNIT_HALF_STROKE,
    };
  });
}

function _getOwnerArmAndHandBoxes(
  pose: Readonly<TransferFramePose>,
  emphasisHalf: number,
): StockObstacleBox[] {
  const { ownerX, handX, handY } = pose;
  const ownerY = 160;
  return [
    {
      xMin: ownerX - emphasisHalf,
      xMax: ownerX + emphasisHalf,
      yMin: Math.min(ownerY, handY - 10),
      yMax: Math.max(ownerY, handY - 10),
    },
    {
      xMin: Math.min(ownerX, handX) - emphasisHalf,
      xMax: Math.max(ownerX, handX) + emphasisHalf,
      yMin: Math.min(handY - 10, handY) - emphasisHalf,
      yMax: Math.max(handY - 10, handY) + emphasisHalf,
    },
    { xMin: handX - 5, xMax: handX + 5, yMin: handY - 5, yMax: handY + 5 },
  ];
}

/** Returns exact head, body, briefcase, arm, and hand boxes for one pose. */
export function getTransferOwnerBoxesForPose(
  pose: Readonly<TransferFramePose>,
  metrics: Readonly<TransferThemeMetrics>,
): StockObstacleBox[] {
  const { personStrokeHalf, emphasisHalf } = metrics;
  const { ownerX } = pose;
  const ownerY = 160;
  return [
    {
      xMin: ownerX - 7 - personStrokeHalf,
      xMax: ownerX + 7 + personStrokeHalf,
      yMin: ownerY - 21 - personStrokeHalf,
      yMax: ownerY - 7 + personStrokeHalf,
    },
    {
      xMin: ownerX - 10 - personStrokeHalf,
      xMax: ownerX + 10 + personStrokeHalf,
      yMin: ownerY - 4 - personStrokeHalf,
      yMax: ownerY + 25 + personStrokeHalf,
    },
    {
      xMin: ownerX + 9 - personStrokeHalf,
      xMax: ownerX + 19 + personStrokeHalf,
      yMin: ownerY + 5 - personStrokeHalf,
      yMax: ownerY + 16 + personStrokeHalf,
    },
    ..._getOwnerArmAndHandBoxes(pose, emphasisHalf),
  ];
}

function _getFolioAndCopyBoxesForPose(
  input: Readonly<Input>,
  pose: Readonly<TransferFramePose>,
  metrics: Readonly<TransferThemeMetrics>,
): StockObstacleBox[] {
  const { defaultHalf, emphasisHalf } = metrics;
  const folioHeight = input.artifacts.length * 86 + 10;
  const folioBody: StockObstacleBox = {
    xMin: pose.folioX - defaultHalf,
    xMax: pose.folioX + 264 + defaultHalf,
    yMin: 198 - defaultHalf,
    yMax: 198 + folioHeight + defaultHalf,
  };
  const folioHandle: StockObstacleBox = {
    xMin: pose.folioX + 100 - emphasisHalf,
    xMax: pose.folioX + 150 + emphasisHalf,
    yMin: 184 - emphasisHalf,
    yMax: 198,
  };
  const copyBoxes: StockObstacleBox[] = pose.copiesVisible
    ? pose.copyXs.map((copyX, index) => {
        const rowY = 210 + index * 86;
        return {
          xMin: copyX - TRANSFER_UNIT_HALF_STROKE,
          xMax: copyX + 240 + TRANSFER_UNIT_HALF_STROKE,
          yMin: rowY - TRANSFER_UNIT_HALF_STROKE,
          yMax: rowY + 80 + TRANSFER_UNIT_HALF_STROKE,
        };
      })
    : [];
  return [folioBody, folioHandle, ...copyBoxes];
}

/**
 * Collects every coexisting bench, original card, folio body/handle, copy
 * card, and owner glyph/arm/hand box across `timeline`.
 */
export function getTransferObstacleBoxes(
  options: Readonly<TransferObstacleOptions>,
): StockObstacleBox[] {
  const {
    input,
    timeline,
    metrics,
    isSlotVisible,
    includeFolioAndCopies,
    includeOwner,
  } = options;
  const visiblePoses = timeline.filter(isSlotVisible);
  if (visiblePoses.length === 0) {
    return [];
  }
  return [
    ..._getBenchBoxes(metrics.heavyHalf),
    ..._getOriginalCardBoxes(input),
    ...visiblePoses.flatMap((pose) => {
      return [
        ...(includeFolioAndCopies
          ? _getFolioAndCopyBoxesForPose(input, pose, metrics)
          : []),
        ...(includeOwner ? getTransferOwnerBoxesForPose(pose, metrics) : []),
      ];
    }),
  ];
}
