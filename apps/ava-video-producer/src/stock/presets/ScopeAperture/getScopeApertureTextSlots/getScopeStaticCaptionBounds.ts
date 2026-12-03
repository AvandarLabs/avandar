import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  createScopeBounds,
  getScopeApertureRect,
  type ScopeFrameSnapshot,
  type ScopeThemeMetrics,
} from "../ScopeApertureTextGeometry";
import {
  applyScopeObstaclesToEdges,
  getScopeApertureInnerBounds,
  getVisibleTopicObstaclesAtFrame,
  type ScopeEdges,
  type ScopeSceneBands,
} from "./getScopeFrameBounds";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";

/** Shared timeline and pre-measured bands for static scope captions. */
export type ScopeStaticCaptionContext = {
  timeline: readonly ScopeFrameSnapshot[];
  metrics: Readonly<ScopeThemeMetrics>;
  sceneBands: Readonly<ScopeSceneBands>;
};

const CANVAS_EDGES: ScopeEdges = {
  left: 0,
  top: 0,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
};

/** Bounds `broadTopic` above the contracting aperture and coexisting labels. */
export function getScopeHeadingBounds(
  slot: WrappedTextSlot,
  context: Readonly<ScopeStaticCaptionContext>,
): StockTextRectangle {
  const { timeline, metrics, sceneBands } = context;
  const settledTopics = timeline[timeline.length - 1].topics;
  const bands = getStockSlotLineBounds(slot);
  const edges = timeline.reduce<ScopeEdges>((current, snapshot) => {
    if (!snapshot.headingVisible) {
      return current;
    }
    const aperture = getScopeApertureRect(snapshot.contraction);
    const afterAperture = snapshot.apertureVisible
      ? {
          ...current,
          bottom: Math.min(current.bottom, aperture.y - metrics.defaultHalf),
        }
      : current;
    const obstacles = [
      ...(snapshot.insideVisible ? sceneBands.insideLabel : []),
      ...(snapshot.questionVisible ? sceneBands.focusedQuestion : []),
      ...getVisibleTopicObstaclesAtFrame(
        snapshot,
        settledTopics,
        sceneBands,
        metrics.defaultHalf,
      ),
    ];
    return applyScopeObstaclesToEdges(bands, afterAperture, obstacles);
  }, CANVAS_EDGES);
  return createScopeBounds(edges);
}

/** Bounds `insideLabel` between `broadTopic` and the aperture top stroke. */
export function getScopeInsideLabelBounds(
  slot: WrappedTextSlot,
  context: Readonly<ScopeStaticCaptionContext>,
): StockTextRectangle {
  const { timeline, metrics, sceneBands } = context;
  const settledTopics = timeline[timeline.length - 1].topics;
  const bands = getStockSlotLineBounds(slot);
  const edges = timeline.reduce<ScopeEdges>((current, snapshot) => {
    if (!snapshot.insideVisible) {
      return current;
    }
    const aperture = getScopeApertureRect(snapshot.contraction);
    const afterAperture = snapshot.apertureVisible
      ? {
          ...current,
          bottom: Math.min(current.bottom, aperture.y - metrics.defaultHalf),
        }
      : current;
    const obstacles = [
      ...(snapshot.headingVisible ? sceneBands.broadTopic : []),
      ...(snapshot.questionVisible ? sceneBands.focusedQuestion : []),
      ...getVisibleTopicObstaclesAtFrame(
        snapshot,
        settledTopics,
        sceneBands,
        metrics.defaultHalf,
      ),
    ];
    return applyScopeObstaclesToEdges(bands, afterAperture, obstacles);
  }, CANVAS_EDGES);
  return createScopeBounds(edges);
}

/** Bounds `focusedQuestion` inside the aperture and above visible topics. */
export function getScopeFocusedQuestionBounds(
  slot: WrappedTextSlot,
  context: Readonly<ScopeStaticCaptionContext>,
): StockTextRectangle {
  const { timeline, metrics, sceneBands } = context;
  const settledTopics = timeline[timeline.length - 1].topics;
  const bands = getStockSlotLineBounds(slot);
  const apertureBounds = timeline.reduce<StockTextRectangle>(
    (current, snapshot) => {
      if (!snapshot.questionVisible || !snapshot.apertureVisible) {
        return current;
      }
      return getIntersectedStockBounds(
        current,
        getScopeApertureInnerBounds(slot, snapshot.contraction, metrics),
      );
    },
    STOCK_TEXT_CANVAS,
  );
  const edges = timeline.reduce<ScopeEdges>(
    (current, snapshot) => {
      if (!snapshot.questionVisible) {
        return current;
      }
      const obstacles = [
        ...(snapshot.insideVisible ? sceneBands.insideLabel : []),
        ...(snapshot.outsideVisible ? sceneBands.outsideLabel : []),
        ...getVisibleTopicObstaclesAtFrame(
          snapshot,
          settledTopics,
          sceneBands,
          metrics.defaultHalf,
        ),
      ];
      return applyScopeObstaclesToEdges(bands, current, obstacles);
    },
    {
      left: apertureBounds.x,
      top: apertureBounds.y,
      right: apertureBounds.x + apertureBounds.width,
      bottom: apertureBounds.y + apertureBounds.height,
    },
  );
  return createScopeBounds(edges);
}

/** Bounds `outsideLabel` below the contracting aperture and all topics. */
export function getScopeOutsideCaptionBounds(
  slot: WrappedTextSlot,
  context: Readonly<ScopeStaticCaptionContext>,
): StockTextRectangle {
  const { timeline, metrics, sceneBands } = context;
  const settledTopics = timeline[timeline.length - 1].topics;
  const bands = getStockSlotLineBounds(slot);
  const edges = timeline.reduce<ScopeEdges>((current, snapshot) => {
    if (!snapshot.outsideVisible) {
      return current;
    }
    const aperture = getScopeApertureRect(snapshot.contraction);
    const afterAperture = snapshot.apertureVisible
      ? {
          ...current,
          top: Math.max(
            current.top,
            aperture.y + aperture.height + metrics.defaultHalf,
          ),
        }
      : current;
    const obstacles = [
      ...(snapshot.questionVisible ? sceneBands.focusedQuestion : []),
      ...getVisibleTopicObstaclesAtFrame(
        snapshot,
        settledTopics,
        sceneBands,
        metrics.defaultHalf,
      ),
    ];
    return applyScopeObstaclesToEdges(bands, afterAperture, obstacles);
  }, CANVAS_EDGES);
  return createScopeBounds(edges);
}
