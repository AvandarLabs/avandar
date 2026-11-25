import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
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

/** Translates a list of 2D boxes by `(deltaX, deltaY)`. */
export function shiftScopeBoxes(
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
    const textBoxes = shiftScopeBoxes(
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
