import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  SUPPORT_PERSON_SCALE,
  SUPPORT_TAIL_MITER_BOTTOM,
  SUPPORT_UNIT_HALF_STROKE,
  createSupportBounds,
  doSupportIntervalsOverlap,
  type SupportBox,
  type SupportFramePose,
  type SupportThemeMetrics,
} from "../SupportRequestTextGeometry";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";

type SupportEdges = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

type ClearedBoundsOptions = {
  slot: WrappedTextSlot;
  initial: Readonly<SupportEdges>;
  timeline: readonly SupportFramePose[];
  metrics: Readonly<SupportThemeMetrics>;
  isSlotVisible: (pose: Readonly<SupportFramePose>) => boolean;
  includeBubbles: boolean;
  includeStaticFurniture: boolean;
  includeParticipants: boolean;
  extraObstacles?: readonly SupportBox[];
};

const REQUEST_BUBBLE_BOXES: readonly SupportBox[] = [
  {
    xMin: 60 - SUPPORT_UNIT_HALF_STROKE,
    xMax: 450 + SUPPORT_UNIT_HALF_STROKE,
    yMin: 55 - SUPPORT_UNIT_HALF_STROKE,
    yMax: 181 + SUPPORT_UNIT_HALF_STROKE,
  },
  {
    xMin: 225 - SUPPORT_UNIT_HALF_STROKE,
    xMax: 255 + SUPPORT_UNIT_HALF_STROKE,
    yMin: 181,
    yMax: SUPPORT_TAIL_MITER_BOTTOM,
  },
];

const RESPONSE_BUBBLE_BOXES: readonly SupportBox[] = [
  {
    xMin: 510 - SUPPORT_UNIT_HALF_STROKE,
    xMax: 900 + SUPPORT_UNIT_HALF_STROKE,
    yMin: 55 - SUPPORT_UNIT_HALF_STROKE,
    yMax: 181 + SUPPORT_UNIT_HALF_STROKE,
  },
  {
    xMin: 640 - SUPPORT_UNIT_HALF_STROKE,
    xMax: 670 + SUPPORT_UNIT_HALF_STROKE,
    yMin: 181,
    yMax: SUPPORT_TAIL_MITER_BOTTOM,
  },
];

function _getStaticFurnitureBoxes(
  metrics: Readonly<SupportThemeMetrics>,
): SupportBox[] {
  return [
    {
      xMin: 330 - metrics.defaultHalf,
      xMax: 570 + metrics.defaultHalf,
      yMin: 310 - metrics.defaultHalf,
      yMax: 365 + metrics.defaultHalf,
    },
    {
      xMin: 300 - metrics.emphasisHalf,
      xMax: 640 + metrics.emphasisHalf,
      yMin: 370 - metrics.emphasisHalf,
      yMax: 425,
    },
    {
      xMin: 205 - metrics.emphasisHalf,
      xMax: 260 + metrics.emphasisHalf,
      yMin: 365,
      yMax: 425,
    },
  ];
}

function _getRequesterBoxes(
  metrics: Readonly<SupportThemeMetrics>,
): SupportBox[] {
  const { personStrokeHalf, heavyHalf } = metrics;
  return [
    {
      xMin: 240 - 10 * SUPPORT_PERSON_SCALE - personStrokeHalf,
      xMax: 240 + 12 * SUPPORT_PERSON_SCALE + personStrokeHalf,
      yMin: 330 - 21 * SUPPORT_PERSON_SCALE - personStrokeHalf,
      yMax: 330 + 24 * SUPPORT_PERSON_SCALE + personStrokeHalf,
    },
    {
      xMin: 240 - heavyHalf,
      xMax: 330 + heavyHalf,
      yMin: 330 - heavyHalf,
      yMax: 365 + heavyHalf,
    },
  ];
}

function _getParticipantBoxesForPose(
  pose: Readonly<SupportFramePose>,
  metrics: Readonly<SupportThemeMetrics>,
): SupportBox[] {
  const { personStrokeHalf, heavyHalf, emphasisHalf } = metrics;
  const colleagueBody: SupportBox = {
    xMin: pose.colleagueX - 10 * SUPPORT_PERSON_SCALE - personStrokeHalf,
    xMax: pose.colleagueX + 10 * SUPPORT_PERSON_SCALE + personStrokeHalf,
    yMin: 330 - 21 * SUPPORT_PERSON_SCALE - personStrokeHalf,
    yMax: 330 + 25 * SUPPORT_PERSON_SCALE + personStrokeHalf,
  };
  const colleagueArm: SupportBox = {
    xMin: Math.min(pose.colleagueX, pose.handX) - heavyHalf,
    xMax: Math.max(pose.colleagueX, pose.handX) + heavyHalf,
    yMin: Math.min(330, pose.handY) - heavyHalf,
    yMax: Math.max(330, pose.handY) + heavyHalf,
  };
  const colleagueHand: SupportBox = {
    xMin: pose.handX - 5,
    xMax: pose.handX + 5,
    yMin: pose.handY - 5,
    yMax: pose.handY + 5,
  };
  const chairBoxes: SupportBox[] = pose.chairVisible
    ? [
        {
          xMin: pose.chairX - emphasisHalf,
          xMax: pose.chairX + 55 + emphasisHalf,
          yMin: 375 - emphasisHalf,
          yMax: 410 + emphasisHalf,
        },
      ]
    : [];
  return [
    ..._getRequesterBoxes(metrics),
    colleagueBody,
    colleagueArm,
    colleagueHand,
    ...chairBoxes,
  ];
}

function _applyOneObstacle(
  edges: SupportEdges,
  band: Readonly<SupportBox>,
  obstacle: Readonly<SupportBox>,
): SupportEdges {
  const overlapX = doSupportIntervalsOverlap(
    band.xMin,
    band.xMax,
    obstacle.xMin,
    obstacle.xMax,
  );
  const overlapY = doSupportIntervalsOverlap(
    band.yMin,
    band.yMax,
    obstacle.yMin,
    obstacle.yMax,
  );
  if (overlapX && overlapY) {
    return obstacle.yMin <= band.yMin
      ? { ...edges, top: Math.max(edges.top, obstacle.yMax) }
      : { ...edges, bottom: Math.min(edges.bottom, obstacle.yMin) };
  }
  if (overlapX) {
    return obstacle.yMax <= band.yMin
      ? { ...edges, top: Math.max(edges.top, obstacle.yMax) }
      : { ...edges, bottom: Math.min(edges.bottom, obstacle.yMin) };
  }
  if (overlapY) {
    return obstacle.xMax <= band.xMin
      ? { ...edges, left: Math.max(edges.left, obstacle.xMax) }
      : { ...edges, right: Math.min(edges.right, obstacle.xMin) };
  }
  return edges;
}

function _getObstaclesForPose(
  pose: Readonly<SupportFramePose>,
  options: Readonly<ClearedBoundsOptions>,
  staticFurniture: readonly SupportBox[],
): SupportBox[] {
  return [
    ...(options.includeBubbles && pose.requestVisible
      ? REQUEST_BUBBLE_BOXES
      : []),
    ...(options.includeBubbles && pose.responseVisible
      ? RESPONSE_BUBBLE_BOXES
      : []),
    ...(options.includeStaticFurniture && pose.worktableVisible
      ? staticFurniture
      : []),
    ...(options.includeParticipants && pose.participantsVisible
      ? _getParticipantBoxesForPose(pose, options.metrics)
      : []),
  ];
}

/**
 * Tightens a slot's available rectangle against bubbles, tails, worktable,
 * chairs, person glyphs, and animated hands across every coexisting frame.
 */
export function getSupportObstacleClearedBounds(
  options: Readonly<ClearedBoundsOptions>,
): StockTextRectangle {
  const bands = getStockSlotLineBounds(options.slot);
  if (bands.length === 0) {
    return createSupportBounds(options.initial);
  }
  const staticFurniture = _getStaticFurnitureBoxes(options.metrics);
  const afterExtra = bands.reduce<SupportEdges>(
    (current, band) => {
      return (options.extraObstacles ?? []).reduce((nextEdges, obstacle) => {
        return _applyOneObstacle(nextEdges, band, obstacle);
      }, current);
    },
    { ...options.initial },
  );
  const finalEdges = options.timeline.reduce<SupportEdges>((current, pose) => {
    if (!options.isSlotVisible(pose)) {
      return current;
    }
    const obstacles = _getObstaclesForPose(pose, options, staticFurniture);
    if (obstacles.length === 0) {
      return current;
    }
    return bands.reduce((updated, band) => {
      return obstacles.reduce((nextEdges, obstacle) => {
        return _applyOneObstacle(nextEdges, band, obstacle);
      }, updated);
    }, current);
  }, afterExtra);
  return createSupportBounds(finalEdges);
}
