import {
  EXPERTISE_PERSON_SCALE,
  EXPERTISE_UNIT_HALF_STROKE,
  type ExpertiseFramePose,
  type ExpertiseHandPose,
  type ExpertiseThemeMetrics,
} from "../ExpertiseRoleExchangeTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../ExpertiseRoleExchange.schema";

type ExpertiseObstacleOptions = {
  input: Input;
  timeline: readonly ExpertiseFramePose[];
  metrics: Readonly<ExpertiseThemeMetrics>;
  isSlotVisible: (pose: Readonly<ExpertiseFramePose>) => boolean;
};

function _getPersonBoxes(
  hand: Readonly<ExpertiseHandPose>,
  metrics: Readonly<ExpertiseThemeMetrics>,
): StockObstacleBox[] {
  const { personStrokeHalf, heavyHalf } = metrics;
  const body: StockObstacleBox = {
    xMin: hand.seatX - 10 * EXPERTISE_PERSON_SCALE - personStrokeHalf,
    xMax: hand.seatX + 10 * EXPERTISE_PERSON_SCALE + personStrokeHalf,
    yMin: 290 - 21 * EXPERTISE_PERSON_SCALE - personStrokeHalf,
    yMax: 290 + 25 * EXPERTISE_PERSON_SCALE + personStrokeHalf,
  };
  const arm: StockObstacleBox = {
    xMin: Math.min(hand.seatX, hand.handX) - heavyHalf,
    xMax: Math.max(hand.seatX, hand.handX) + heavyHalf,
    yMin: Math.min(290, hand.handY) - heavyHalf,
    yMax: Math.max(290, hand.handY) + heavyHalf,
  };
  const handCircle: StockObstacleBox = {
    xMin: hand.handX - 5,
    xMax: hand.handX + 5,
    yMin: hand.handY - 5,
    yMax: hand.handY + 5,
  };
  return [body, arm, handCircle];
}

function _getFoldGuideBox(
  toolX: number,
  demonstration: number,
  defaultHalf: number,
): StockObstacleBox {
  const dx = 45 * demonstration;
  const slant = Math.hypot(dx, 24);
  const cosTheta = slant > 0 ? dx / slant : 0;
  const sinHalf = Math.sqrt(Math.max(0, (1 - cosTheta) / 2));
  const miterRatio = sinHalf > 0 ? 1 / sinHalf : Number.POSITIVE_INFINITY;
  const rightExtension =
    miterRatio <= 4 ? (defaultHalf * (dx + slant)) / 24 : defaultHalf;
  return {
    xMin: toolX - defaultHalf,
    xMax: toolX + dx + 45 + rightExtension,
    yMin: 301 - defaultHalf,
    yMax: 325 + defaultHalf,
  };
}

function _getToolBoxes(
  input: Readonly<Input>,
  pose: Readonly<ExpertiseFramePose>,
  defaultHalf: number,
): StockObstacleBox[] {
  if (!pose.toolVisible) {
    return [];
  }
  const baseRect: StockObstacleBox = {
    xMin: pose.toolX,
    xMax: pose.toolX + 90,
    yMin: 325,
    yMax: 333,
  };
  const topic = input.topics[pose.topicIndex];
  const toolShape =
    topic.demonstration === "fold-guide"
      ? _getFoldGuideBox(pose.toolX, pose.demonstration, defaultHalf)
      : {
          xMin: Math.min(pose.toolX + 6, pose.toolX + 12 - defaultHalf),
          xMax: Math.max(pose.toolX + 84, pose.toolX + 66 + defaultHalf),
          yMin: 317 - defaultHalf,
          yMax: Math.max(325, 317 + defaultHalf),
        };
  return [baseRect, toolShape];
}

function _getWorktableBoxes(
  input: Readonly<Input>,
  pose: Readonly<ExpertiseFramePose>,
  metrics: Readonly<ExpertiseThemeMetrics>,
): StockObstacleBox[] {
  const { emphasisHalf, defaultHalf } = metrics;
  return [
    {
      xMin: 290 - emphasisHalf,
      xMax: 675 + emphasisHalf,
      yMin: 330 - emphasisHalf,
      yMax: 356 + emphasisHalf,
    },
    {
      xMin: 320 - emphasisHalf,
      xMax: 320 + emphasisHalf,
      yMin: 356,
      yMax: 390,
    },
    {
      xMin: 655 - emphasisHalf,
      xMax: 655 + emphasisHalf,
      yMin: 356,
      yMax: 390,
    },
    {
      xMin: 350 - EXPERTISE_UNIT_HALF_STROKE,
      xMax: 610 + EXPERTISE_UNIT_HALF_STROKE,
      yMin: 312 - EXPERTISE_UNIT_HALF_STROKE,
      yMax: 328 + EXPERTISE_UNIT_HALF_STROKE,
    },
    ..._getToolBoxes(input, pose, defaultHalf),
  ];
}

/**
 * Collects every person glyph, hand, worktable, mat, and demonstration tool
 * obstacle box that coexists with a slot across `timeline`.
 */
export function getExpertiseObstacleBoxes(
  options: Readonly<ExpertiseObstacleOptions>,
): StockObstacleBox[] {
  const { input, timeline, metrics, isSlotVisible } = options;
  const visiblePoses = timeline.filter(isSlotVisible);
  if (visiblePoses.length === 0) {
    return [];
  }
  return visiblePoses.flatMap((pose) => {
    const peopleBoxes = ([0, 1] as const).flatMap((index) => {
      return pose.peopleVisible[index]
        ? _getPersonBoxes(pose.hands[index], metrics)
        : [];
    });
    const tableBoxes = pose.worktableVisible
      ? _getWorktableBoxes(input, pose, metrics)
      : [];
    return [...peopleBoxes, ...tableBoxes];
  });
}
