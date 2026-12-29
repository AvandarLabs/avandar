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

type SlotFromHintOptions = {
  item: string;
  role: ResolvedTypeStyle;
  tokenPath: string;
  text: string;
  fontSize: number;
  x: number;
  y: number;
  anchor?: "start" | "middle" | "end";
  hint?: TextFitHint;
};

type WrappedSlotFromHintOptions = SlotFromHintOptions & {
  maxLines: number;
  width: number;
  normalizeWhitespace: boolean;
  breakLongWords: boolean;
};

type ContainerOptions<Slot extends TextSlot> = {
  slot: Slot;
  container: TextFitContainer;
};

/** The rectangle a slot's paint may use inside its enclosing box. */
function _getBoundsFromContainer({
  slot,
  container,
}: Readonly<ContainerOptions<TextSlot>>): StockTextRectangle {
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

/** Resolves the classic admission rule a hint asks the slot to keep. */
function _getClassicValidation(
  hint: Readonly<TextFitHint> | undefined,
): SingleLineTextSlot["classicValidation"] {
  if (hint?.classicValidation?.policy === "width-only") {
    return undefined;
  }
  // A reference font budget is itself the frozen classic admission rule.
  return (
    hint?.classicValidation ??
    (hint?.classicReference ? undefined : { policy: "unbounded" })
  );
}

/** Narrows a slot to the inside of its enclosing box. */
export function withContainer<Slot extends TextSlot>({
  slot,
  container,
}: Readonly<ContainerOptions<Slot>>): Slot {
  const bounds = _getBoundsFromContainer({ slot, container });
  return {
    ...slot,
    ...(slot.policy === "single-line" ? { width: bounds.width } : {}),
    availableBounds: bounds,
  };
}

/** Intersects the rounded enclosure with the budget and keeps slot width. */
export function withEnclosingBounds<Slot extends TextSlot>({
  slot,
  container,
}: Readonly<ContainerOptions<Slot>>): Slot {
  const enclosure = _getBoundsFromContainer({ slot, container });
  const bounds = slot.availableBounds;
  if (!bounds) {
    return { ...slot, availableBounds: enclosure };
  }
  const x = Math.max(bounds.x, enclosure.x);
  const y = Math.max(bounds.y, enclosure.y);
  return {
    ...slot,
    availableBounds: {
      x,
      y,
      width:
        Math.min(bounds.x + bounds.width, enclosure.x + enclosure.width) - x,
      height:
        Math.min(bounds.y + bounds.height, enclosure.y + enclosure.height) - y,
    },
  };
}

/** Builds the single-line slot a `Text` draws, from its props and hint. */
export function getSingleLineSlotFromHint({
  hint,
  ...common
}: Readonly<SlotFromHintOptions>): SingleLineTextSlot {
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
    classicValidation: _getClassicValidation(hint),
    classicReference: hint?.classicReference,
    availableBounds: hint?.bounds,
    envelopeTexts: hint?.envelopeTexts,
    unsupportedGeometry: hint?.unsupportedGeometry,
    unsupportedGeometryField: hint?.unsupportedGeometryField,
  };
  if (!hint?.container) {
    return slot;
  }
  const enclosed = { slot, container: hint.container };
  return hint.bounds ? withEnclosingBounds(enclosed) : withContainer(enclosed);
}

/** Builds the wrapped slot a `FitText` draws, from its props and hint. */
export function getWrappedSlotFromHint({
  hint,
  maxLines,
  width,
  normalizeWhitespace,
  breakLongWords,
  ...common
}: Readonly<WrappedSlotFromHintOptions>): WrappedTextSlot {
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
    unsupportedGeometryField: hint?.unsupportedGeometryField,
  };
  return hint?.container
    ? withContainer({ slot, container: hint.container })
    : slot;
}
