import { prop } from "@avandar/utils";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  createPocketNeighbor,
  getPocketSlotDiagnostic,
  POCKET_UNIT_HALF_STROKE,
  type PocketThemeMetrics,
} from "../PocketInferenceTextGeometry";
import {
  createPocketBaseSlot,
  getPocketIntersectedRectangles,
  getPocketRoundedInnerBounds,
  type PocketInternalSlotContext,
  type PocketSlotSeed,
} from "./getPocketSlotHelpers";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";

function _getInputPoseBounds(
  slot: WrappedTextSlot,
  inputY: number,
  metrics: Readonly<PocketThemeMetrics>,
): StockTextRectangle {
  const deltaY = inputY - 228;
  return getPocketIntersectedRectangles([
    {
      x: STOCK_TEXT_CANVAS.x,
      y: STOCK_TEXT_CANVAS.y - deltaY,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    },
    getPocketRoundedInnerBounds(slot, {
      left: 202,
      top: 228,
      width: 556,
      height: 94,
      radius: metrics.writingRadius,
      strokeHalf: POCKET_UNIT_HALF_STROKE,
    }),
    getPocketRoundedInnerBounds(slot, {
      left: metrics.deviceX,
      top: 90 - deltaY,
      width: metrics.deviceWidth,
      height: 414,
      radius: metrics.deviceRadius,
      strokeHalf: metrics.defaultHalf,
    }),
  ]);
}

function _getInputSeeds(
  context: Readonly<PocketInternalSlotContext>,
): PocketSlotSeed[] {
  const { input } = context;
  return [
    {
      fieldPath: ["input", "label"],
      text: input.input.label,
      x: 214,
      y: 244,
      width: 532,
      fontSize: 12,
      maxLines: 1,
    },
    {
      fieldPath: ["input", "text"],
      text: input.input.text,
      x: 214,
      y: 266,
      width: 532,
      fontSize: 12,
      maxLines: 4,
    },
  ];
}

/** Returns declared input panel slots across all visible arrival poses. */
export function getPocketInputSlots(
  context: Readonly<PocketInternalSlotContext>,
): WrappedTextSlot[] {
  const { theme, metrics, timeline } = context;
  const visibleYs = timeline
    .filter((pose) => {
      return pose.inputVisible;
    })
    .map(prop("inputY"));
  const sampledYs = visibleYs.length > 0 ? visibleYs : [228];
  const diagnostic = getPocketSlotDiagnostic({
    theme,
    boxNeighbor: createPocketNeighbor("input.panel", "sketch.box"),
    motionNeighbor: createPocketNeighbor("input.panel", "motion.reveal.easing"),
  });
  return _getInputSeeds(context).map((seed) => {
    const baseSlot = createPocketBaseSlot(seed, theme, diagnostic);
    const availableBounds = getPocketIntersectedRectangles(
      sampledYs.map((inputY) => {
        return _getInputPoseBounds(baseSlot, inputY, metrics);
      }),
    );
    return { ...baseSlot, availableBounds };
  });
}
