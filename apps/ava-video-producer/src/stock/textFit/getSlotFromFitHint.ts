import { getRoundedRectInsetFromTextSlot } from "../primitives/getRoundedRectInsetFromTextSlot";
import { STOCK_TEXT_CANVAS } from "../primitives/stockTextSlots";
import type { ResolvedTypeStyle } from "../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitContainer, TextFitHint } from "./textFit.types";

/** The rectangle a slot's paint may use inside its enclosing box. */
export function getBoundsFromContainer(
  slot: TextSlot,
  container: Readonly<TextFitContainer>,
): StockTextRectangle {
  const { left, top, width, height, radius, stroke } = container;
  const inset =
    stroke +
    getRoundedRectInsetFromTextSlot({
      slot,
      width,
      height,
      radius,
      stroke,
      top,
    });
  return {
    x: left + inset,
    y: top + stroke,
    width: Math.max(0.01, width - inset * 2),
    height: Math.max(0.01, height - stroke * 2),
  };
}

type Common = Readonly<{
  item: string;
  role: ResolvedTypeStyle;
  tokenPath: string;
  text: string;
  fontSize: number;
  x: number;
  y: number;
  anchor?: "start" | "middle" | "end";
  hint?: TextFitHint;
}>;

/** Builds the single-line slot a `Text` draws, from its props and hint. */
export function getSingleLineSlotFromHint({
  hint,
  ...common
}: Common): SingleLineTextSlot {
  const slot: SingleLineTextSlot = {
    item: hint?.item ?? common.item,
    slotId: hint?.slotId ?? `${common.tokenPath}:${common.text}`,
    fieldPath: hint?.fieldPath ?? [],
    tokenPath: common.tokenPath,
    text: common.text,
    role: common.role,
    fontSize: common.fontSize,
    x: common.x,
    y: common.y,
    anchor: common.anchor,
    policy: "single-line",
    width: hint?.width ?? hint?.bounds?.width ?? STOCK_TEXT_CANVAS.width,
    // A reference font budget is itself the frozen classic admission rule.
    classicValidation:
      hint?.classicValidation === null
        ? undefined
        : (hint?.classicValidation ??
          (hint?.classicReference ? undefined : { policy: "unbounded" })),
    classicReference: hint?.classicReference,
    availableBounds: hint?.bounds,
    envelopeTexts: hint?.envelopeTexts,
    unsupportedGeometry: hint?.unsupportedGeometry,
  };
  return hint?.container ? withContainer(slot, hint.container) : slot;
}

/** Narrows a slot to the inside of its enclosing box. */
export function withContainer<Slot extends TextSlot>(
  slot: Slot,
  container: Readonly<TextFitContainer>,
): Slot {
  const bounds = getBoundsFromContainer(slot, container);
  return {
    ...slot,
    ...(slot.policy === "single-line" ? { width: bounds.width } : {}),
    availableBounds: bounds,
  };
}

/** Builds the wrapped slot a `FitText` draws, from its props and hint. */
export function getWrappedSlotFromHint({
  hint,
  maxLines,
  width,
  normalizeWhitespace,
  breakLongWords,
  ...common
}: Common &
  Readonly<{
    maxLines: number;
    width: number;
    normalizeWhitespace: boolean;
    breakLongWords: boolean;
  }>): WrappedTextSlot {
  const slot: WrappedTextSlot = {
    item: hint?.item ?? common.item,
    slotId: hint?.slotId ?? `${common.tokenPath}:${common.text}`,
    fieldPath: hint?.fieldPath ?? [],
    tokenPath: common.tokenPath,
    text: common.text,
    role: common.role,
    fontSize: common.fontSize,
    x: common.x,
    y: common.y,
    anchor: common.anchor,
    width,
    maxLines,
    normalizeWhitespace,
    breakLongWords,
    availableBounds: hint?.bounds,
    unsupportedGeometry: hint?.unsupportedGeometry,
  };
  return hint?.container ? withContainer(slot, hint.container) : slot;
}
