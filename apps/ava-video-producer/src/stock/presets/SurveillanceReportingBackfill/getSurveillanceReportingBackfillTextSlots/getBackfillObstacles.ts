import {
  BACKFILL_UNIT_HALF_STROKE,
  type BackfillFramePose,
  type BackfillThemeMetrics,
  type BackfillTokenPose,
} from "../SurveillanceReportingBackfillTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../SurveillanceReportingBackfill.schema";

function _getRectStrokeEdges(
  x: number,
  y: number,
  width: number,
  height: number,
  half: number,
): StockObstacleBox[] {
  return [
    { xMin: x - half, xMax: x + width + half, yMin: y - half, yMax: y + half },
    {
      xMin: x - half,
      xMax: x + width + half,
      yMin: y + height - half,
      yMax: y + height + half,
    },
    { xMin: x - half, xMax: x + half, yMin: y - half, yMax: y + height + half },
    {
      xMin: x + width - half,
      xMax: x + width + half,
      yMin: y - half,
      yMax: y + height + half,
    },
  ];
}

function _getPriorOutlineBoxes(input: Readonly<Input>): StockObstacleBox[] {
  if (!input.showPriorOutline) {
    return [];
  }
  const binWidth = 480 / input.eventBins.length;
  return input.eventBins.flatMap((bin, index) => {
    const prior = input.records.filter((record) => {
      return record.eventBinId === bin.id && record.firstSnapshot === 0;
    }).length;
    if (prior === 0) {
      return [];
    }
    return _getRectStrokeEdges(
      68 + index * binWidth + 12,
      480 - prior * 18,
      binWidth - 24,
      prior * 18,
      BACKFILL_UNIT_HALF_STROKE,
    );
  });
}

function _getTokenBox(
  token: Readonly<BackfillTokenPose>,
  deltaX = 0,
  deltaY = 0,
): StockObstacleBox {
  const half = BACKFILL_UNIT_HALF_STROKE;
  return {
    xMin: token.x - 13 - half - deltaX,
    xMax: token.x + 13 + half - deltaX,
    yMin: token.y - 12 - half - deltaY,
    yMax: token.y + 4 + half - deltaY,
  };
}

/**
 * Returns non-text stroke and opaque token obstacles across all 180 frames
 * for static `surveillance-reporting-backfill` labels.
 */
export function getBackfillStaticObstacles(
  input: Readonly<Input>,
  timeline: readonly BackfillFramePose[],
  metrics: Readonly<BackfillThemeMetrics>,
): StockObstacleBox[] {
  const priorOutlines = _getPriorOutlineBoxes(input);
  const frameObstacles = timeline.flatMap((pose) => {
    const tab: StockObstacleBox = {
      xMin: pose.tabX,
      xMax: pose.tabX + 380,
      yMin: 198 - metrics.emphasisHalf,
      yMax: 198 + metrics.emphasisHalf,
    };
    return [
      tab,
      ...pose.tokens.map((token) => {
        return _getTokenBox(token);
      }),
    ];
  });
  return [...priorOutlines, ...frameObstacles];
}

/**
 * Returns later-painted opaque token boxes shifted into the static reference
 * frame of `orderedIndex` across all 180 frames.
 */
export function getBackfillTokenObstaclesForIndex(
  timeline: readonly BackfillFramePose[],
  orderedIndex: number,
): StockObstacleBox[] {
  return timeline.flatMap((pose) => {
    const self = pose.tokens[orderedIndex];
    const deltaX = self.x - self.finalX;
    const deltaY = self.y - self.finalY;
    return pose.tokens.slice(orderedIndex + 1).map((other) => {
      return _getTokenBox(other, deltaX, deltaY);
    });
  });
}
