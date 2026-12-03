import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  RETAIL_SHELF_ITEM,
  type ShelfSlotDiagnostic,
} from "../RetailShelfReplenishmentTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";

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

/** Seed fields for one raw secondary shelf quantity counter slot. */
export type ShelfSecondaryRawSeed = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  envelopeTexts?: readonly string[];
  x: number;
  y: number;
  width: number;
  diagnostic?: ShelfSlotDiagnostic;
};

/** Creates a normalized wrapped slot without premature geometry diagnostics. */
export function createShelfBaseSlot(
  seed: Readonly<ShelfBaseSlotSeed>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  return getStockLabelSlot(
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
}

/** Creates a raw single-line slot using the `text.graphic.secondary` role. */
export function createShelfSecondaryRawSlot(
  options: Readonly<ShelfSecondaryRawSeed>,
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

/** Returns true when a shelf slot and envelope texts are blank. */
export function isBlankShelfSlot(slot: Readonly<TextSlot>): boolean {
  const texts = [slot.text, ...(slot.envelopeTexts ?? [])];
  return texts.every((text) => {
    return text.trim().length === 0;
  });
}

/** Measures per-line stroked bands for wrapped or raw shelf slots. */
export function getShelfSlotLineBands(
  slot: Readonly<TextSlot>,
): StockSlotLineBox[] {
  if (slot.policy === "single-line") {
    const paint = getStockTextPaint(slot);
    return paint ? [paint] : [];
  }
  return getStockSlotLineBounds(slot);
}
