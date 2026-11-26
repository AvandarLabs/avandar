import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  RETAIL_SHELF_ITEM,
  type ShelfSlotDiagnostic,
} from "../RetailShelfReplenishmentTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { StockBoundsEdges } from "../../../primitives/getBoundsClearedOfObstacles";

/** Seed fields for one wrapped Retail Shelf Replenishment label slot. */
export type ShelfBaseSlotSeed = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
};

/** Creates a normalized wrapped slot with optional geometry diagnostics. */
export function createShelfBaseSlot(
  seed: Readonly<ShelfBaseSlotSeed>,
  theme: ResolvedVideoTheme,
  diagnostic: ShelfSlotDiagnostic | undefined,
): WrappedTextSlot {
  const base = getStockLabelSlot(
    theme,
    RETAIL_SHELF_ITEM,
    seed.fieldPath,
    seed.text,
    seed.x,
    seed.y,
    seed.width,
    seed.fontSize,
    seed.maxLines,
  );
  return {
    ...base,
    ...(diagnostic ?? {}),
  };
}

/** Creates a raw single-line slot using the `text.graphic.secondary` role. */
export function createShelfSecondaryRawSlot(
  options: Readonly<{
    fieldPath: ReadonlyArray<string | number>;
    text: string;
    envelopeTexts?: readonly string[];
    x: number;
    y: number;
    width: number;
    diagnostic?: ShelfSlotDiagnostic;
  }>,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot {
  const secondary = theme.semantic.text.graphic.secondary;
  const role = {
    ...secondary,
    fontStyle: undefined,
    letterSpacing: undefined,
    textTransform: undefined,
    fontVariantNumeric: undefined,
    strokeWidth: undefined,
    alpha: 1,
  };
  return {
    item: RETAIL_SHELF_ITEM,
    slotId: options.fieldPath.join("."),
    fieldPath: options.fieldPath,
    tokenPath: "text.graphic.secondary",
    text: options.text,
    ...(options.envelopeTexts ? { envelopeTexts: options.envelopeTexts } : {}),
    role,
    fontSize: role.fontSize,
    x: options.x,
    y: options.y,
    width: options.width,
    anchor: "start",
    policy: "single-line",
    classicValidation: { policy: "unbounded" },
    ...(options.diagnostic ?? {}),
  };
}

/** Measures per-line stroked bands for a wrapped shelf label slot. */
export function getShelfSlotLineBands(
  slot: WrappedTextSlot,
): StockSlotLineBox[] {
  return getStockSlotLineBounds(slot);
}

/** Converts a rectangle into four directional edges for obstacle clearance. */
export function shelfRectangleToEdges(
  rectangle: Readonly<StockTextRectangle>,
): StockBoundsEdges {
  return {
    left: rectangle.x,
    top: rectangle.y,
    right: rectangle.x + rectangle.width,
    bottom: rectangle.y + rectangle.height,
  };
}
