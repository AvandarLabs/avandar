import { STOCK_TEXT_CANVAS } from "../primitives/stockTextSlots";
import type { ResolvedTypeStyle } from "../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  WrappedTextSlot,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitHint } from "./textFit.types";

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
  return {
    item: common.item,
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
    height: hint?.bounds?.height,
    classicValidation: hint?.classicValidation ?? { policy: "unbounded" },
    classicReference: hint?.classicReference,
    availableBounds: hint?.bounds,
    envelopeTexts: hint?.envelopeTexts,
    unsupportedGeometry: hint?.unsupportedGeometry,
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
  return {
    item: common.item,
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
}
