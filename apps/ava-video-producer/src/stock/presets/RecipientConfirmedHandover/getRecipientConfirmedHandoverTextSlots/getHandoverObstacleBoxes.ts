import { getStrokeObstacleBoxes } from "../../../primitives/getStrokeObstacleBoxes";
import { HANDOVER_UNIT_HALF_STROKE } from "../RecipientConfirmedHandoverTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../RecipientConfirmedHandover.schema";
import type {
  HandoverFramePose,
  HandoverThemeMetrics,
} from "../RecipientConfirmedHandoverTextGeometry";

function _getPersonGlyphBox(
  centerX: number,
  centerY: number,
  size: number,
  personStrokeHalf: number,
  isWorker: boolean,
): StockObstacleBox {
  const scale = size / 48;
  const maxLocalX = isWorker ? 19 : 10;
  return {
    xMin: centerX + (-10 - personStrokeHalf) * scale,
    xMax: centerX + (maxLocalX + personStrokeHalf) * scale,
    yMin: centerY + (-21 - personStrokeHalf) * scale,
    yMax: centerY + (25 + personStrokeHalf) * scale,
  };
}

function _getStaticFurnitureBoxes(
  input: Readonly<Input>,
  metrics: Readonly<HandoverThemeMetrics>,
): StockObstacleBox[] {
  const { defaultHalf, emphasisHalf, personStrokeHalf } = metrics;
  const shelves = input.contents.map((_content, index) => {
    const shelfY = 210 + index * 80;
    return {
      xMin: 190,
      xMax: 335,
      yMin: shelfY - emphasisHalf,
      yMax: shelfY + emphasisHalf,
    };
  });
  return [
    _getPersonGlyphBox(368, 95, 36, personStrokeHalf, true),
    {
      xMin: 353 - HANDOVER_UNIT_HALF_STROKE,
      xMax: 493 + HANDOVER_UNIT_HALF_STROKE,
      yMin: 165 - HANDOVER_UNIT_HALF_STROKE,
      yMax: 465 + HANDOVER_UNIT_HALF_STROKE,
    },
    {
      xMin: 520 - defaultHalf,
      xMax: 678 + defaultHalf,
      yMin: 165 - defaultHalf,
      yMax: 475 + defaultHalf,
    },
    {
      xMin: 704 - HANDOVER_UNIT_HALF_STROKE,
      xMax: 930 + HANDOVER_UNIT_HALF_STROKE,
      yMin: 90 - HANDOVER_UNIT_HALF_STROKE,
      yMax: 557 + HANDOVER_UNIT_HALF_STROKE,
    },
    ...shelves,
  ];
}

function _getRecipientArmBoxes(
  pose: Readonly<HandoverFramePose>,
  armHalf: number,
): StockObstacleBox[] {
  const shoulder = { x: pose.recipientX, y: pose.recipientY };
  const elbow = { x: pose.recipientX - 12, y: pose.handY + 9 };
  const hand = { x: pose.handX, y: pose.handY };
  return [
    ...getStrokeObstacleBoxes({
      points: [shoulder, elbow, hand],
      halfStroke: armHalf,
      lineCap: "round",
      minimumLength: 0,
      minimumBisectorLength: 1e-12,
      minimumSinHalfAngle: 0,
    }),
    {
      xMin: hand.x - 3,
      xMax: hand.x + 3,
      yMin: hand.y - 3,
      yMax: hand.y + 3,
    },
  ];
}

/** Collects static furniture, worker, unit, and recipient boxes at one pose. */
export function getHandoverOutsideObstaclesForPose(
  input: Readonly<Input>,
  pose: Readonly<HandoverFramePose>,
  metrics: Readonly<HandoverThemeMetrics>,
): StockObstacleBox[] {
  const { outlineHalf, armHalf, personStrokeHalf } = metrics;
  const unitBoxes = pose.units.map((unit) => {
    return {
      xMin: unit.x - 12 - outlineHalf,
      xMax: unit.x + 12 + outlineHalf,
      yMin: unit.y - 14 - outlineHalf,
      yMax: unit.y + 14 + outlineHalf,
    };
  });
  return [
    ..._getStaticFurnitureBoxes(input, metrics),
    ...unitBoxes,
    _getPersonGlyphBox(
      pose.recipientX,
      pose.recipientY,
      30,
      personStrokeHalf,
      false,
    ),
    ..._getRecipientArmBoxes(pose, armHalf),
  ];
}

/** Collects the receipt tick path obstacle when tick acknowledgement shows. */
export function getHandoverReceiptTickObstacles(
  input: Readonly<Input>,
  timeline: readonly HandoverFramePose[],
  metrics: Readonly<HandoverThemeMetrics>,
): StockObstacleBox[] {
  if (
    input.acknowledgementMark !== "tick" ||
    !timeline.some((pose) => {
      return pose.ackVisible;
    })
  ) {
    return [];
  }
  return getStrokeObstacleBoxes({
    points: [
      { x: 875, y: 542 },
      { x: 884, y: 550 },
      { x: 901, y: 532 },
    ],
    halfStroke: metrics.emphasisHalf,
    lineCap: "butt",
    minimumLength: 0,
    minimumBisectorLength: 1e-12,
    minimumSinHalfAngle: 0,
  });
}
