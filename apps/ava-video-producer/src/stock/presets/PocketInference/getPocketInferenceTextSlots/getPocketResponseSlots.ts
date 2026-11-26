import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  createPocketNeighbor,
  getPocketSlotDiagnostic,
  POCKET_UNIT_HALF_STROKE,
  type PocketFramePose,
  type PocketThemeMetrics,
} from "../PocketInferenceTextGeometry";
import {
  createPocketBaseSlot,
  getPocketEdgesFromRectangle,
  getPocketIntersectedRectangles,
  getPocketRoundedInnerBounds,
  type PocketInternalSlotContext,
  type PocketSlotSeed,
} from "./getPocketSlotHelpers";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";

function _getResponseObstacles(
  metrics: Readonly<PocketThemeMetrics>,
  timeline: readonly PocketFramePose[],
): StockObstacleBox[] {
  const maxProgress = timeline.reduce((maximum, pose) => {
    return Math.max(maximum, pose.responseProgress);
  }, 0);
  const finalProgress = timeline[timeline.length - 1]?.responseProgress ?? 1;
  const obstacles: StockObstacleBox[] = [
    {
      xMin: 202,
      xMax: 758 + metrics.defaultHalf,
      yMin: 336 - metrics.defaultHalf,
      yMax: 336 + metrics.defaultHalf,
    },
    {
      xMin: 758 - metrics.defaultHalf,
      xMax: 758 + metrics.defaultHalf,
      yMin: 336 - metrics.defaultHalf,
      yMax: 336 + 142 * maxProgress,
    },
  ];
  return finalProgress < 1
    ? [
        ...obstacles,
        {
          xMin: 203,
          xMax: 757,
          yMin: 336 + 142 * finalProgress,
          yMax: 478,
        },
      ]
    : obstacles;
}

function _getResponseSeeds(
  context: Readonly<PocketInternalSlotContext>,
): PocketSlotSeed[] {
  const { input } = context;
  return [
    {
      fieldPath: ["response", "label"],
      text: input.response.label,
      x: 214,
      y: 354,
      width: 532,
      fontSize: 12,
      maxLines: 1,
    },
    ...input.response.lines.map((text, index): PocketSlotSeed => {
      return {
        fieldPath: ["response", "lines", index],
        text,
        x: 214,
        y: 378 + index * 34,
        width: 532,
        fontSize: 12,
        maxLines: 2,
      };
    }),
  ];
}

function _getResponseSlotBounds(
  baseSlot: WrappedTextSlot,
  metrics: Readonly<PocketThemeMetrics>,
): StockTextRectangle {
  return getPocketIntersectedRectangles([
    STOCK_TEXT_CANVAS,
    getPocketRoundedInnerBounds(baseSlot, {
      left: 202,
      top: 336,
      width: 556,
      height: 142,
      radius: metrics.writingRadius,
      strokeHalf: POCKET_UNIT_HALF_STROKE,
    }),
    getPocketRoundedInnerBounds(baseSlot, {
      left: metrics.deviceX,
      top: 90,
      width: metrics.deviceWidth,
      height: 414,
      radius: metrics.deviceRadius,
      strokeHalf: metrics.defaultHalf,
    }),
  ]);
}

/** Returns declared response label and line slots inside the response box. */
export function getPocketResponseSlots(
  context: Readonly<PocketInternalSlotContext>,
): WrappedTextSlot[] {
  const { theme, metrics, timeline } = context;
  const obstacles = _getResponseObstacles(metrics, timeline);
  const diagnostic = getPocketSlotDiagnostic({
    theme,
    boxNeighbor: createPocketNeighbor("response.panel", "sketch.box"),
    shapeNeighbor: createPocketNeighbor(
      "response.accentBorder",
      "sketch.shape",
    ),
    motionNeighbor: createPocketNeighbor(
      "response.panel",
      "motion.reveal.easing",
    ),
  });
  return _getResponseSeeds(context).map((seed) => {
    const baseSlot = createPocketBaseSlot(seed, theme, diagnostic);
    const bounds = _getResponseSlotBounds(baseSlot, metrics);
    return {
      ...baseSlot,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getStockSlotLineBounds(baseSlot),
        initial: getPocketEdgesFromRectangle(bounds),
        obstacles,
      }),
    };
  });
}
