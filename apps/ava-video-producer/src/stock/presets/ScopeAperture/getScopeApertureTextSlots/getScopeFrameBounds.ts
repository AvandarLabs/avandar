import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  SCOPE_RULE_HALF_SPAN,
  SCOPE_RULE_OFFSET_Y,
  createScopeBounds,
  doScopeIntervalsOverlap,
  getScopeApertureRect,
  type ScopeBox,
  type ScopeFrameSnapshot,
  type ScopeThemeMetrics,
  type ScopeTopicFramePose,
} from "../ScopeApertureTextGeometry";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";

/** Mutable four-edge box used while accumulating clearance limits. */
export type ScopeEdges = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

/** Pre-measured bands for static captions and settled topic slots. */
export type ScopeSceneBands = {
  broadTopic: ScopeBox[];
  focusedQuestion: ScopeBox[];
  insideLabel: ScopeBox[];
  outsideLabel: ScopeBox[];
  topics: ScopeBox[][];
};

type TopicBoundsOptions = {
  slot: WrappedTextSlot;
  topicIndex: number;
  included: boolean;
  settled: Readonly<ScopeTopicFramePose>;
  timeline: readonly ScopeFrameSnapshot[];
  metrics: Readonly<ScopeThemeMetrics>;
  sceneBands: Readonly<ScopeSceneBands>;
};

function _shiftBoxes(
  boxes: readonly ScopeBox[],
  deltaX: number,
  deltaY: number,
): ScopeBox[] {
  return boxes.map((box) => {
    return {
      xMin: box.xMin + deltaX,
      xMax: box.xMax + deltaX,
      yMin: box.yMin + deltaY,
      yMax: box.yMax + deltaY,
    };
  });
}

function _applyOneObstacle(
  edges: ScopeEdges,
  band: Readonly<ScopeBox>,
  obstacle: Readonly<ScopeBox>,
): ScopeEdges {
  const overlapX = doScopeIntervalsOverlap(
    band.xMin,
    band.xMax,
    obstacle.xMin,
    obstacle.xMax,
  );
  const overlapY = doScopeIntervalsOverlap(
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

/** Tightens four box edges against a list of 2D obstacle boxes. */
export function applyScopeObstaclesToEdges(
  bands: readonly ScopeBox[],
  initial: Readonly<ScopeEdges>,
  obstacles: readonly ScopeBox[],
): ScopeEdges {
  return bands.reduce<ScopeEdges>(
    (current, band) => {
      return obstacles.reduce((nextEdges, obstacle) => {
        return _applyOneObstacle(nextEdges, band, obstacle);
      }, current);
    },
    { ...initial },
  );
}

/** Computes inner rounded-rect aperture bounds for one slot at one progress. */
export function getScopeApertureInnerBounds(
  slot: WrappedTextSlot,
  contraction: number,
  metrics: Readonly<ScopeThemeMetrics>,
): StockTextRectangle {
  const aperture = getScopeApertureRect(contraction);
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: aperture.width,
    height: aperture.height,
    radius: metrics.cellRadius,
    stroke: metrics.defaultHalf,
    top: aperture.y,
  });
  return createScopeBounds({
    left: aperture.x + metrics.defaultHalf + inset,
    top: aperture.y + metrics.defaultHalf,
    right: aperture.x + aperture.width - metrics.defaultHalf - inset,
    bottom: aperture.y + aperture.height - metrics.defaultHalf,
  });
}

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

/** Returns translated topic text and rule boxes for all visible topics. */
export function getVisibleTopicObstaclesAtFrame(
  frameSnapshot: Readonly<ScopeFrameSnapshot>,
  settledTopics: readonly ScopeTopicFramePose[],
  sceneBands: Readonly<ScopeSceneBands>,
  defaultHalf: number,
  skipTopicIndex = -1,
): ScopeBox[] {
  return frameSnapshot.topics.flatMap((pose, index) => {
    if (index === skipTopicIndex || !pose.visible) {
      return [];
    }
    const settled = settledTopics[index];
    const textBoxes = _shiftBoxes(
      sceneBands.topics[index],
      pose.x - settled.x,
      pose.y - settled.y,
    );
    return [
      ...textBoxes,
      {
        xMin: pose.x - SCOPE_RULE_HALF_SPAN,
        xMax: pose.x + SCOPE_RULE_HALF_SPAN,
        yMin: pose.y + SCOPE_RULE_OFFSET_Y - defaultHalf,
        yMax: pose.y + SCOPE_RULE_OFFSET_Y + defaultHalf,
      },
    ];
  });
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
        _shiftBoxes(obstacles, settled.x - pose.x, settled.y - pose.y),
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
