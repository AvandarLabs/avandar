import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  SCOPE_RULE_OFFSET_Y,
  createScopeBounds,
  type ScopeBox,
  type ScopeFrameSnapshot,
  type ScopeThemeMetrics,
  type ScopeTopicFramePose,
} from "../ScopeApertureTextGeometry";
import {
  applyScopeObstaclesToEdges,
  getScopeApertureInnerBounds,
  getVisibleTopicObstaclesAtFrame,
  shiftScopeBoxes,
  type ScopeEdges,
  type ScopeSceneBands,
} from "./getScopeFrameBounds";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";

type TopicBoundsOptions = {
  slot: WrappedTextSlot;
  topicIndex: number;
  included: boolean;
  settled: Readonly<ScopeTopicFramePose>;
  timeline: readonly ScopeFrameSnapshot[];
  metrics: Readonly<ScopeThemeMetrics>;
  sceneBands: Readonly<ScopeSceneBands>;
};

function _getShiftedApertureBounds(
  slot: WrappedTextSlot,
  pose: Readonly<ScopeTopicFramePose>,
  settled: Readonly<ScopeTopicFramePose>,
  contraction: number,
  metrics: Readonly<ScopeThemeMetrics>,
): StockTextRectangle {
  const deltaX = pose.x - settled.x;
  const deltaY = pose.y - settled.y;
  const shiftedSlot: WrappedTextSlot = {
    ...slot,
    x: slot.x + deltaX,
    y: slot.y + deltaY,
  };
  const liveBounds = getScopeApertureInnerBounds(
    shiftedSlot,
    contraction,
    metrics,
  );
  return {
    x: liveBounds.x - deltaX,
    y: liveBounds.y - deltaY,
    width: liveBounds.width,
    height: liveBounds.height,
  };
}

function _getTopicCanvasAndRuleBounds(
  effectiveFrames: readonly ScopeFrameSnapshot[],
  topicIndex: number,
  settled: Readonly<ScopeTopicFramePose>,
  defaultHalf: number,
): StockTextRectangle {
  const shiftsX = effectiveFrames.map((snapshot) => {
    return snapshot.topics[topicIndex].x - settled.x;
  });
  const shiftsY = effectiveFrames.map((snapshot) => {
    return snapshot.topics[topicIndex].y - settled.y;
  });
  return createScopeBounds({
    left: Math.max(
      0,
      ...shiftsX.map((delta) => {
        return -delta;
      }),
    ),
    top: Math.max(
      0,
      settled.y + SCOPE_RULE_OFFSET_Y + defaultHalf,
      ...shiftsY.map((delta) => {
        return -delta;
      }),
    ),
    right: Math.min(
      STOCK_TEXT_CANVAS.width,
      ...shiftsX.map((delta) => {
        return STOCK_TEXT_CANVAS.width - delta;
      }),
    ),
    bottom: Math.min(
      STOCK_TEXT_CANVAS.height,
      ...shiftsY.map((delta) => {
        return STOCK_TEXT_CANVAS.height - delta;
      }),
    ),
  });
}

function _getExcludedSettledBounds(
  settledX: number,
  defaultHalf: number,
): StockTextRectangle {
  return settledX < 240
    ? createScopeBounds({
        left: 0,
        top: 0,
        right: 240 - defaultHalf,
        bottom: STOCK_TEXT_CANVAS.height,
      })
    : createScopeBounds({
        left: 720 + defaultHalf,
        top: 0,
        right: STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.height,
      });
}

function _getTopicContainerBounds(
  options: Readonly<TopicBoundsOptions>,
): StockTextRectangle {
  const { slot, topicIndex, included, settled, timeline, metrics } = options;
  const visibleFrames = timeline.filter((snapshot) => {
    return snapshot.topics[topicIndex].visible;
  });
  const effectiveFrames =
    visibleFrames.length > 0 ? visibleFrames : [timeline[timeline.length - 1]];
  const initialBounds = _getTopicCanvasAndRuleBounds(
    effectiveFrames,
    topicIndex,
    settled,
    metrics.defaultHalf,
  );
  return effectiveFrames.reduce<StockTextRectangle>((current, snapshot) => {
    if (!snapshot.apertureVisible) {
      return current;
    }
    const pose = snapshot.topics[topicIndex];
    if (included || snapshot.contraction === 0) {
      return getIntersectedStockBounds(
        current,
        _getShiftedApertureBounds(
          slot,
          pose,
          settled,
          snapshot.contraction,
          metrics,
        ),
      );
    }
    if (snapshot.contraction === 1) {
      return getIntersectedStockBounds(
        current,
        _getExcludedSettledBounds(settled.x, metrics.defaultHalf),
      );
    }
    return current;
  }, initialBounds);
}

function _getCoexistingTopicObstacles(
  snapshot: Readonly<ScopeFrameSnapshot>,
  settledTopics: readonly ScopeTopicFramePose[],
  sceneBands: Readonly<ScopeSceneBands>,
  defaultHalf: number,
  topicIndex: number,
): ScopeBox[] {
  return [
    ...getVisibleTopicObstaclesAtFrame(
      snapshot,
      settledTopics,
      sceneBands,
      defaultHalf,
      topicIndex,
    ),
    ...(snapshot.headingVisible ? sceneBands.broadTopic : []),
    ...(snapshot.questionVisible ? sceneBands.focusedQuestion : []),
    ...(snapshot.insideVisible ? sceneBands.insideLabel : []),
    ...(snapshot.outsideVisible ? sceneBands.outsideLabel : []),
  ];
}

/**
 * Computes available bounds for one topic label across canvas edges, aperture
 * poses, its own rule stroke, and every coexisting caption or sibling topic.
 */
export function getScopeTopicSlotBounds(
  options: Readonly<TopicBoundsOptions>,
): StockTextRectangle {
  const { slot, topicIndex, settled, timeline, metrics, sceneBands } = options;
  const containerBounds = _getTopicContainerBounds(options);
  const bands = getStockSlotLineBounds(slot);
  if (bands.length === 0) {
    return containerBounds;
  }
  const settledTopics = timeline[timeline.length - 1].topics;
  const clearedEdges = timeline.reduce<ScopeEdges>(
    (current, snapshot) => {
      const pose = snapshot.topics[topicIndex];
      if (!pose.visible) {
        return current;
      }
      const obstacles = _getCoexistingTopicObstacles(
        snapshot,
        settledTopics,
        sceneBands,
        metrics.defaultHalf,
        topicIndex,
      );
      return applyScopeObstaclesToEdges(
        bands,
        current,
        shiftScopeBoxes(obstacles, settled.x - pose.x, settled.y - pose.y),
      );
    },
    {
      left: containerBounds.x,
      top: containerBounds.y,
      right: containerBounds.x + containerBounds.width,
      bottom: containerBounds.y + containerBounds.height,
    },
  );
  return createScopeBounds(clearedEdges);
}
