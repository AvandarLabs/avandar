import {
  DIALOGUE_UNIT_HALF_STROKE,
  type DialogueBubbleRect,
  type DialogueFramePose,
  type DialogueThemeMetrics,
} from "../InterpretedCaseDialogueTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../InterpretedCaseDialogue.schema";

function _getButtSegmentBox(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  halfStroke: number,
): StockObstacleBox {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy);
  if (length === 0) {
    return { xMin: x1, xMax: x1, yMin: y1, yMax: y1 };
  }
  const normalX = (Math.abs(dy) / length) * halfStroke;
  const normalY = (Math.abs(dx) / length) * halfStroke;
  return {
    xMin: Math.min(x1, x2) - normalX,
    xMax: Math.max(x1, x2) + normalX,
    yMin: Math.min(y1, y2) - normalY,
    yMax: Math.max(y1, y2) + normalY,
  };
}

function _getLegendSwatchBoxes(): StockObstacleBox[] {
  const half = DIALOGUE_UNIT_HALF_STROKE;
  return [
    { xMin: 48 - half, xMax: 58 + half, yMin: 70 - half, yMax: 80 + half },
    { xMin: 510 - half, xMax: 520 + half, yMin: 70 - half, yMax: 80 + half },
  ];
}

function _getPeopleAndTableBoxes(
  input: Readonly<Input>,
  metrics: Readonly<DialogueThemeMetrics>,
): StockObstacleBox[] {
  const tHalf = metrics.tableHalf;
  const pHalf = metrics.personHalf;
  const sHalf = DIALOGUE_UNIT_HALF_STROKE;
  const sightline: StockObstacleBox[] = input.showSightlines
    ? [{ xMin: 220, xMax: 740, yMin: 467 - sHalf, yMax: 467 + sHalf }]
    : [];
  return [
    { xMin: 300, xMax: 660, yMin: 500 - tHalf, yMax: 500 + tHalf },
    { xMin: 330 - tHalf, xMax: 330 + tHalf, yMin: 500, yMax: 540 },
    { xMin: 630 - tHalf, xMax: 630 + tHalf, yMin: 500, yMax: 540 },
    ...sightline,
    {
      xMin: 200 - pHalf,
      xMax: 222 + pHalf,
      yMin: 464 - pHalf,
      yMax: 509 + pHalf,
    },
    {
      xMin: 740 - pHalf,
      xMax: 762 + pHalf,
      yMin: 464 - pHalf,
      yMax: 509 + pHalf,
    },
    {
      xMin: 470 - pHalf,
      xMax: 492 + pHalf,
      yMin: 489 - pHalf,
      yMax: 534 + pHalf,
    },
  ];
}

function _getGestureBoxes(
  pose: Readonly<DialogueFramePose>,
  emphasisHalf: number,
): StockObstacleBox[] {
  const interpreterY = 510 - (pose.first + pose.second) * 14;
  return [
    _getButtSegmentBox(210, 485, 250, 490 - pose.first * 20, emphasisHalf),
    _getButtSegmentBox(750, 485, 710, 490 - pose.second * 20, emphasisHalf),
    _getButtSegmentBox(480, 510, 450, interpreterY, emphasisHalf),
    _getButtSegmentBox(480, 510, 510, interpreterY, emphasisHalf),
  ];
}

/** Collects every non-text obstacle outside bubbles active at `pose`. */
export function getDialogueOuterObstacles(
  input: Readonly<Input>,
  bubbles: readonly DialogueBubbleRect[],
  pose: Readonly<DialogueFramePose>,
  metrics: Readonly<DialogueThemeMetrics>,
): StockObstacleBox[] {
  const mountedBubbles = bubbles
    .filter((bubble) => {
      return pose.frame > bubble.mountAfterFrame;
    })
    .map((bubble) => {
      return {
        xMin: bubble.x - bubble.strokeHalf,
        xMax: bubble.x + bubble.width + bubble.strokeHalf,
        yMin: bubble.y - bubble.strokeHalf,
        yMax: bubble.y + bubble.height + bubble.strokeHalf,
      };
    });
  return [
    ..._getLegendSwatchBoxes(),
    ...mountedBubbles,
    ..._getPeopleAndTableBoxes(input, metrics),
    ..._getGestureBoxes(pose, metrics.emphasisHalf),
  ];
}
