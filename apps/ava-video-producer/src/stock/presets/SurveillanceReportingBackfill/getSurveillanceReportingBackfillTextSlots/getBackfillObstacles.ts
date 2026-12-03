import {
  BACKFILL_UNIT_HALF_STROKE,
  type BackfillFramePose,
  type BackfillMotionKind,
  type BackfillThemeMetrics,
  type BackfillTokenPose,
} from "../SurveillanceReportingBackfillTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../SurveillanceReportingBackfill.schema";
import type { BackfillObstacle } from "./clearBackfillObstacleBands";

const NO_MOTION: readonly BackfillMotionKind[] = [];
const ENTRANCE_MOTION: readonly BackfillMotionKind[] = ["entrance"];
const TRAVEL_MOTION: readonly BackfillMotionKind[] = ["travel"];

function _getRectStrokeEdges(
  x: number,
  y: number,
  width: number,
  height: number,
  half: number,
): BackfillObstacle[] {
  const boxes: StockObstacleBox[] = [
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
  return boxes.map((box) => {
    return { box, kind: "box", motions: NO_MOTION };
  });
}

function _getPriorOutlineObstacles(
  input: Readonly<Input>,
  hasRoughBox: boolean,
): BackfillObstacle[] {
  if (!input.showPriorOutline) {
    return [];
  }
  const binWidth = 480 / input.eventBins.length;
  return input.eventBins.flatMap((bin, index) => {
    const x = 68 + index * binWidth + 12;
    const width = binWidth - 24;
    const prior = input.records.filter((record) => {
      return record.eventBinId === bin.id && record.firstSnapshot === 0;
    }).length;
    if (prior === 0) {
      if (!hasRoughBox) {
        return [];
      }
      const half = BACKFILL_UNIT_HALF_STROKE;
      return [
        {
          box: {
            xMin: x - half,
            xMax: x + width + half,
            yMin: 480 - half,
            yMax: 480 + half,
          },
          kind: "box",
          motions: NO_MOTION,
        },
      ];
    }
    return _getRectStrokeEdges(
      x,
      480 - prior * 18,
      width,
      prior * 18,
      BACKFILL_UNIT_HALF_STROKE,
    );
  });
}

function _createTokenObstacle(
  token: Readonly<BackfillTokenPose>,
  motions: readonly BackfillMotionKind[],
  deltaX = 0,
  deltaY = 0,
): BackfillObstacle {
  const half = BACKFILL_UNIT_HALF_STROKE;
  return {
    box: {
      xMin: token.x - 13 - half - deltaX,
      xMax: token.x + 13 + half - deltaX,
      yMin: token.y - 12 - half - deltaY,
      yMax: token.y + 4 + half - deltaY,
    },
    kind: "box",
    motions,
  };
}

function _getPoseKey(pose: Readonly<BackfillFramePose>): string {
  const tokenPart = pose.tokens
    .map((token) => {
      return `${token.x.toFixed(3)},${token.y.toFixed(3)},${Math.abs(token.progress) > 1e-9 ? 1 : 0}`;
    })
    .join(";");
  return `${pose.tabX.toFixed(3)}:${Math.abs(pose.tabProgress) > 1e-9 ? 1 : 0}|${tokenPart}`;
}

/**
 * Returns deduplicated static and per-pose reporting tab, prior outline, and
 * receipt-token obstacles across `timeline` for static backfill labels.
 */
export function getBackfillStaticObstacles(
  input: Readonly<Input>,
  timeline: readonly BackfillFramePose[],
  metrics: Readonly<BackfillThemeMetrics>,
  hasRoughBox: boolean,
): BackfillObstacle[] {
  const priorOutlines = _getPriorOutlineObstacles(input, hasRoughBox);
  const seenKeys = new Set<string>();
  const frameObstacles = timeline.flatMap((pose) => {
    const key = _getPoseKey(pose);
    if (seenKeys.has(key)) {
      return [];
    }
    seenKeys.add(key);
    const tabObstacle: BackfillObstacle = {
      box: {
        xMin: pose.tabX,
        xMax: pose.tabX + 380,
        yMin: 198 - metrics.emphasisHalf,
        yMax: 198 + metrics.emphasisHalf,
      },
      kind: "shape",
      motions: Math.abs(pose.tabProgress) > 1e-9 ? ENTRANCE_MOTION : NO_MOTION,
    };
    const tokenObstacles = pose.tokens.map((token) => {
      const motions =
        token.firstSnapshot === 1 && Math.abs(token.progress) > 1e-9
          ? TRAVEL_MOTION
          : NO_MOTION;
      return _createTokenObstacle(token, motions);
    });
    return [tabObstacle, ...tokenObstacles];
  });
  return [...priorOutlines, ...frameObstacles];
}

/**
 * Returns later-painted opaque token boxes and foreground record text bands
 * shifted into the static reference frame of `orderedIndex` across `timeline`.
 */
export function getBackfillTokenObstaclesForIndex(
  timeline: readonly BackfillFramePose[],
  orderedIndex: number,
  foregroundRecordBoxes: readonly StockObstacleBox[],
): BackfillObstacle[] {
  const seenKeys = new Set<string>();
  return timeline.flatMap((pose) => {
    const self = pose.tokens[orderedIndex];
    const deltaX = self.x - self.finalX;
    const deltaY = self.y - self.finalY;
    const selfMoving =
      self.firstSnapshot === 1 && Math.abs(self.progress) > 1e-9;
    const key = _getPoseKey(pose);
    if (seenKeys.has(key)) {
      return [];
    }
    seenKeys.add(key);
    const laterTokens = pose.tokens.slice(orderedIndex + 1).map((other) => {
      const otherMoving =
        other.firstSnapshot === 1 && Math.abs(other.progress) > 1e-9;
      const motions = selfMoving || otherMoving ? TRAVEL_MOTION : NO_MOTION;
      return _createTokenObstacle(other, motions, deltaX, deltaY);
    });
    const shiftedForeground: BackfillObstacle[] = foregroundRecordBoxes.map(
      (box) => {
        return {
          box: {
            xMin: box.xMin - deltaX,
            xMax: box.xMax - deltaX,
            yMin: box.yMin - deltaY,
            yMax: box.yMax - deltaY,
          },
          kind: "static",
          motions: selfMoving ? TRAVEL_MOTION : NO_MOTION,
        };
      },
    );
    return [...laterTokens, ...shiftedForeground];
  });
}
