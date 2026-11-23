import { ClassicTextMetrics } from "../../../textMetrics/compatibility/ClassicTextMetrics/ClassicTextMetrics";
import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type {
  StockTextLayout,
  TextSlotIdentity,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Fixed supported font sizes keep typography stable at every frame. */
export type FitTextSize = 12 | 14 | 16 | 18 | 20 | 24 | 28 | 32;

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
  slotContext?: TextSlotIdentity;
};

/**
 * Wraps fitted labels with an explicit role, or classic widths when omitted.
 */
export function wrapTextToLines(options: Readonly<TextBounds>): string[] {
  if (!options.role) {
    return ClassicTextMetrics.wrapStockText(options);
  }
  const fitted = getFittedStockTextLayout({ ...options, role: options.role });
  return fitted.profile === "classic"
    ? [...fitted.lines]
    : fitted.layout.lines.map((line) => {
        return line.text;
      });
}

/** Resolves fitted drawing and wrapping with identical authored constraints. */
export function getFittedStockTextLayout(
  options: Readonly<
    TextBounds & {
      role: Readonly<ResolvedTypeStyle>;
      x?: number;
      y?: number;
      anchor?: "start" | "middle" | "end";
    }
  >,
): StockTextLayout {
  // Validate the fixed size and line limits without applying classic widths.
  ClassicTextMetrics.wrapStockText({ ...options, text: "" });
  const result = getStockTextLayoutFromSlot({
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
