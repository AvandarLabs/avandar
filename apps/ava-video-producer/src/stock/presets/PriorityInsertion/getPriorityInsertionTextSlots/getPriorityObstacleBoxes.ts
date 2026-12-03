import { PRIORITY_UNIT_HALF_STROKE } from "../PriorityInsertionTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../PriorityInsertion.schema";
import type { PriorityFramePose } from "../PriorityInsertionTextGeometry";

const ARROW_LEG_LENGTH = Math.hypot(6, 10);
const ARROW_LEG_HALF_X = (PRIORITY_UNIT_HALF_STROKE * 10) / ARROW_LEG_LENGTH;
const ARROW_LEG_HALF_Y = (PRIORITY_UNIT_HALF_STROKE * 6) / ARROW_LEG_LENGTH;

const GUIDE_ARROW_BOXES: readonly StockObstacleBox[] = [
  {
    xMin: 74 - ARROW_LEG_HALF_X,
    xMax: 86 + ARROW_LEG_HALF_X,
    yMin: 160 - ARROW_LEG_HALF_Y,
    yMax: 170 + ARROW_LEG_HALF_Y,
  },
  {
    xMin: 80 - PRIORITY_UNIT_HALF_STROKE,
    xMax: 80 + PRIORITY_UNIT_HALF_STROKE,
    yMin: 160,
    yMax: 532,
  },
];

function _getOriginalSlotBoxes(
  input: Readonly<Input>,
  pose: Readonly<PriorityFramePose>,
): StockObstacleBox[] {
  if (!pose.headerVisible || !input.showOriginalPositions) {
    return [];
  }
  return input.queue.map((_item, index) => {
    const slotTop = 186 + 58 * index;
    return {
      xMin: 96 - PRIORITY_UNIT_HALF_STROKE,
      xMax: 464 + PRIORITY_UNIT_HALF_STROKE,
      yMin: slotTop - PRIORITY_UNIT_HALF_STROKE,
      yMax: slotTop + 56 + PRIORITY_UNIT_HALF_STROKE,
    };
  });
}

function _getBracketBoxes(
  pose: Readonly<PriorityFramePose>,
): StockObstacleBox[] {
  if (!pose.bracketVisible) {
    return [];
  }
  const bendY = pose.insertionY + 24;
  const verticalTop = Math.min(300, bendY);
  const verticalBottom = Math.max(300, bendY);
  return [
    {
      xMin: 760 - PRIORITY_UNIT_HALF_STROKE,
      xMax: 760 + PRIORITY_UNIT_HALF_STROKE,
      yMin: bendY < 300 ? verticalTop - PRIORITY_UNIT_HALF_STROKE : verticalTop,
      yMax:
        bendY > 300
          ? verticalBottom + PRIORITY_UNIT_HALF_STROKE
          : verticalBottom,
    },
    {
      xMin: 460,
      xMax: 760 + PRIORITY_UNIT_HALF_STROKE,
      yMin: bendY - PRIORITY_UNIT_HALF_STROKE,
      yMax: bendY + PRIORITY_UNIT_HALF_STROKE,
    },
  ];
}

function _getCardBox(cardX: number, cardY: number): StockObstacleBox {
  return {
    xMin: cardX - PRIORITY_UNIT_HALF_STROKE,
    xMax: cardX + 360 + PRIORITY_UNIT_HALF_STROKE,
    yMin: cardY - PRIORITY_UNIT_HALF_STROKE,
    yMax: cardY + 48 + PRIORITY_UNIT_HALF_STROKE,
  };
}

/** Collects all static and animated obstacles for non-card text at `pose`. */
export function getPriorityStaticObstaclesForPose(
  input: Readonly<Input>,
  pose: Readonly<PriorityFramePose>,
): StockObstacleBox[] {
  const queueCards = pose.queueYs.flatMap((cardY, index) => {
    return pose.queueVisible[index] ? [_getCardBox(100, cardY)] : [];
  });
  return [
    ...(pose.headerVisible ? GUIDE_ARROW_BOXES : []),
    ..._getOriginalSlotBoxes(input, pose),
    ..._getBracketBoxes(pose),
    ...queueCards,
    ...(pose.incomingVisible
      ? [_getCardBox(pose.incomingX, pose.incomingY)]
      : []),
  ];
}

/** Collects opaque cards painted after queue card `cardIndex` at `pose`. */
export function getPriorityForegroundCardObstacles(
  pose: Readonly<PriorityFramePose>,
  cardIndex: number,
): StockObstacleBox[] {
  const laterQueueCards = pose.queueYs.flatMap((cardY, index) => {
    return index > cardIndex && pose.queueVisible[index]
      ? [_getCardBox(100, cardY)]
      : [];
  });
  return [
    ...laterQueueCards,
    ...(pose.incomingVisible
      ? [_getCardBox(pose.incomingX, pose.incomingY)]
      : []),
  ];
}
