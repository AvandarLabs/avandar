import {
  DIALOGUE_UNIT_HALF_STROKE,
  type DialogueBubbleRect,
  type DialogueFramePose,
  type DialoguePoint,
  type DialogueThemeMetrics,
} from "../InterpretedCaseDialogueTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../InterpretedCaseDialogue.schema";

type DialogueObstacleKind = "box" | "shape" | "plain";
type DialogueBoxObstacle = Readonly<{
  shape: "box";
  box: StockObstacleBox;
  kind: DialogueObstacleKind;
  motion?: "reveal";
}>;
type DialoguePolygonObstacle = Readonly<{
  shape: "polygon";
  points: readonly DialoguePoint[];
  kind: DialogueObstacleKind;
  motion?: "reveal";
}>;

/** Exact 2D outer obstacle primitive with sketch and reveal-motion tags. */
export type DialogueObstacle = DialogueBoxObstacle | DialoguePolygonObstacle;

/** Frame-scoped bubble and non-bubble obstacles for dialogue clearance. */
export type DialoguePoseObstacles = Readonly<{
  frame: number;
  bubbleObstacles: readonly DialogueObstacle[];
  nonBubbleObstacles: readonly DialogueObstacle[];
}>;

function _createBox(
  box: StockObstacleBox,
  kind: DialogueObstacleKind,
  motion?: "reveal",
): DialogueObstacle {
  return { shape: "box", box, kind, motion };
}

function _createSegmentQuad(
  start: DialoguePoint,
  end: DialoguePoint,
  halfStroke: number,
  kind: DialogueObstacleKind,
  motion?: "reveal",
): DialogueObstacle[] {
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  const length = Math.hypot(deltaX, deltaY);
  if (length <= 1e-9) {
    return [];
  }
  const offsetX = (-deltaY / length) * halfStroke;
  const offsetY = (deltaX / length) * halfStroke;
  return [
    {
      shape: "polygon",
      points: [
        { x: start.x + offsetX, y: start.y + offsetY },
        { x: end.x + offsetX, y: end.y + offsetY },
        { x: end.x - offsetX, y: end.y - offsetY },
        { x: start.x - offsetX, y: start.y - offsetY },
      ],
      kind,
      motion,
    },
  ];
}

function _getLegendSwatchObstacles(): DialogueObstacle[] {
  const half = DIALOGUE_UNIT_HALF_STROKE;
  return [
    _createBox(
      { xMin: 48 - half, xMax: 58 + half, yMin: 70 - half, yMax: 80 + half },
      "box",
    ),
    _createBox(
      { xMin: 510 - half, xMax: 520 + half, yMin: 70 - half, yMax: 80 + half },
      "box",
    ),
  ];
}

function _getTableObstacles(
  input: Readonly<Input>,
  tableHalf: number,
): DialogueObstacle[] {
  const unitHalf = DIALOGUE_UNIT_HALF_STROKE;
  const sightline: DialogueObstacle[] = input.showSightlines
    ? [
        _createBox(
          { xMin: 220, xMax: 740, yMin: 467 - unitHalf, yMax: 467 + unitHalf },
          "shape",
        ),
      ]
    : [];
  return [
    _createBox(
      { xMin: 300, xMax: 660, yMin: 500 - tableHalf, yMax: 500 + tableHalf },
      "shape",
    ),
    _createBox(
      { xMin: 330 - tableHalf, xMax: 330 + tableHalf, yMin: 500, yMax: 540 },
      "shape",
    ),
    _createBox(
      { xMin: 630 - tableHalf, xMax: 630 + tableHalf, yMin: 500, yMax: 540 },
      "shape",
    ),
    ...sightline,
  ];
}

function _getSeatedPeopleObstacles(personHalf: number): DialogueObstacle[] {
  const positions: ReadonlyArray<readonly [number, number]> = [
    [210, 485],
    [750, 485],
    [480, 510],
  ];
  return positions.map(([centerX, centerY]) => {
    return _createBox(
      {
        xMin: centerX - 10 - personHalf,
        xMax: centerX + 12 + personHalf,
        yMin: centerY - 21 - personHalf,
        yMax: centerY + 24 + personHalf,
      },
      "plain",
    );
  });
}

function _getGestureObstacles(
  pose: Readonly<DialogueFramePose>,
  emphasisHalf: number,
): DialogueObstacle[] {
  const interpreterY = 510 - (pose.first + pose.second) * 14;
  return [
    ..._createSegmentQuad(
      { x: 210, y: 485 },
      { x: 250, y: 490 - pose.first * 20 },
      emphasisHalf,
      "shape",
      "reveal",
    ),
    ..._createSegmentQuad(
      { x: 750, y: 485 },
      { x: 710, y: 490 - pose.second * 20 },
      emphasisHalf,
      "shape",
      "reveal",
    ),
    ..._createSegmentQuad(
      { x: 480, y: 510 },
      { x: 450, y: interpreterY },
      emphasisHalf,
      "shape",
      "reveal",
    ),
    ..._createSegmentQuad(
      { x: 480, y: 510 },
      { x: 510, y: interpreterY },
      emphasisHalf,
      "shape",
      "reveal",
    ),
  ];
}

/** Collects frame-scoped bubble and non-bubble obstacles active at `pose`. */
export function getDialogueOuterObstacles(
  input: Readonly<Input>,
  bubbles: readonly DialogueBubbleRect[],
  pose: Readonly<DialogueFramePose>,
  metrics: Readonly<DialogueThemeMetrics>,
): DialoguePoseObstacles {
  const bubbleObstacles = bubbles
    .filter((bubble) => {
      return pose.frame > bubble.mountAfterFrame;
    })
    .map((bubble) => {
      return _createBox(
        {
          xMin: bubble.x - bubble.strokeHalf,
          xMax: bubble.x + bubble.width + bubble.strokeHalf,
          yMin: bubble.y - bubble.strokeHalf,
          yMax: bubble.y + bubble.height + bubble.strokeHalf,
        },
        "box",
      );
    });
  return {
    frame: pose.frame,
    bubbleObstacles,
    nonBubbleObstacles: [
      ..._getLegendSwatchObstacles(),
      ..._getTableObstacles(input, metrics.tableHalf),
      ..._getSeatedPeopleObstacles(metrics.personHalf),
      ..._getGestureObstacles(pose, metrics.emphasisHalf),
    ],
  };
}
