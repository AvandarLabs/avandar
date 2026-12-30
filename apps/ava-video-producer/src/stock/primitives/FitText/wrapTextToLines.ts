import { prop } from "@avandar/utils";
import { ClassicTextMetrics } from "../../../textMetrics/compatibility/ClassicTextMetrics/ClassicTextMetrics";
import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type {
  StockTextLayout,
  TextSlotIdentity,
  CheckedWrappedTextSlotContext,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Supported fixed pixel sizes for fitted stock typography. */
export const FIT_TEXT_SIZES = [12, 14, 16, 18, 20, 24, 28, 32] as const;

/** Fixed supported font sizes keep typography stable at every frame. */
export type FitTextSize = (typeof FIT_TEXT_SIZES)[number];

/** Public type for text bounds. */
type TextBounds = {
  text: string;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  /** Split only a token wider than the slot. Ordinary words stay intact. */
  breakLongWords?: boolean;
  /** Treat plain-label hard breaks and tabs as layout spaces only. */
  normalizeWhitespace?: boolean;
  /** Explicit effective role. Omission retains classic direct-call behavior. */
  role?: Readonly<ResolvedTypeStyle>;
  /** Stable producer identity for diagnostics and consumer annotations. */
  slotContext?: TextSlotIdentity | CheckedWrappedTextSlotContext;
};

/**
 * Wraps fitted labels with an explicit role, or classic widths when omitted.
 */
export function wrapTextToLines(options: Readonly<TextBounds>): string[] {
  if (!options.role) {
    return ClassicTextMetrics.wrapStockText(options);
  }
  return getTextLinesFromLayout(
    getFittedStockTextLayout({ ...options, role: options.role }),
  );
}

/**
 * The text of each line a measured layout paints, in either profile. Use it
 * when a drawing depends on how text wrapped, for example to size a card.
 */
export function getTextLinesFromLayout(
  fitted: Readonly<StockTextLayout>,
): string[] {
  return fitted.profile === "classic"
    ? [...fitted.lines]
    : fitted.layout.lines.map(prop("text"));
}

type FittedOptions = Readonly<
  TextBounds & {
    role: Readonly<ResolvedTypeStyle>;
    x?: number;
    y?: number;
    anchor?: "start" | "middle" | "end";
  }
>;
function _assertContext(options: FittedOptions): void {
  const context = options.slotContext;
  if (!context || !("checked" in context) || context.checked !== true) {
    return;
  }
  const fields = [
    "fontId",
    "fontFamily",
    "fontSize",
    "fontWeight",
    "fontStyle",
    "letterSpacing",
    "lineHeight",
    "textTransform",
    "fontVariantNumeric",
    "strokeWidth",
  ] as const;
  if (
    context.text !== options.text ||
    context.x !== (options.x ?? 0) ||
    context.y !== (options.y ?? 0) ||
    context.width !== options.width ||
    context.fontSize !== options.fontSize ||
    context.maxLines !== options.maxLines ||
    (context.anchor ?? "start") !== (options.anchor ?? "start") ||
    (context.normalizeWhitespace ?? false) !==
      (options.normalizeWhitespace ?? false) ||
    (context.breakLongWords ?? false) !== (options.breakLongWords ?? false) ||
    fields.some((field) => {
      return context.role[field] !== options.role[field];
    })
  ) {
    throw new Error(
      `${context.item}/${context.slotId}: invalid-input slotContext`,
    );
  }
}
/** Resolves fitted drawing and wrapping with identical authored constraints. */
export function getFittedStockTextLayout(
  options: FittedOptions,
): StockTextLayout {
  _assertContext(options);
  const context = options.slotContext;
  // Validate the fixed size and line limits without applying classic widths.
  ClassicTextMetrics.wrapStockText({ ...options, text: "" });
  const result = getStockTextLayoutFromSlot({
    ...(context && "checked" in context && context.checked === true
      ? context
      : {}),
    item: options.slotContext?.item ?? "stock-graphic",
    slotId: options.slotContext?.slotId ?? "fitted-text",
    fieldPath: options.slotContext?.fieldPath ?? [],
    tokenPath: options.slotContext?.tokenPath ?? "text.graphic.data",
    text: options.text,
    role: options.role,
    fontSize: options.fontSize,
    width: options.width,
    maxLines: options.maxLines,
    normalizeWhitespace: options.normalizeWhitespace,
    breakLongWords: options.breakLongWords,
    anchor: options.anchor,
    x: options.x ?? 0,
    y: options.y ?? 0,
  });
  if (!result.ok) {
    const issue = result.issues[0];
    throw new Error(
      issue.message ??
        `Text slot ${issue.item}/${issue.slotId}: ${issue.reason}`,
    );
  }
  return result.value;
}
export type { TextBounds };
