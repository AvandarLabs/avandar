import { getTextBoundsFromRun } from "../../../../textMetrics/getTextBoundsFromRun";
import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  getSanitizedSentenceFromInput,
  getSentenceGlyphsFromMeasuredLayout,
  type SentenceGlyph,
} from "../getSentenceGlyphsFromInput";
import {
  createProseLedgerNeighbor,
  getProseFragmentSpans,
  getProseSlotDiagnostic,
  PROSE_LEDGER_ITEM,
  SENTENCE_FONT_SIZE,
  SENTENCE_LINE_GAP,
  SENTENCE_MAX_LINES,
  SENTENCE_UNDERLINE_HALF_STROKE,
  SENTENCE_UNDERLINE_OFFSET_Y,
  SENTENCE_WIDTH,
  SENTENCE_X,
  SENTENCE_Y,
  type ProseFragmentSpan,
} from "../ProseLedgerTextGeometry";
import type { TextLayoutLine } from "../../../../textMetrics/textMetrics.types";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ProseMeasurementLedger.schema";

type SentenceSlotOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

type UnderlineCheckResult = {
  slot: WrappedTextSlot;
  underlinedBottomY: number | undefined;
};

type LineCollisionOptions = {
  line: Readonly<TextLayoutLine>;
  nextLine: Readonly<TextLayoutLine> | undefined;
  lineY: number;
  nextY: number | undefined;
  textStroke: number;
  hasUnderline: boolean;
};

function _lineHasUnderlinedSpan(
  lineGlyphs: readonly SentenceGlyph[],
  spans: readonly ProseFragmentSpan[],
): boolean {
  return lineGlyphs.some((glyph) => {
    return spans.some((span) => {
      return (
        span.role !== "connector" &&
        glyph.start < span.end &&
        glyph.end > span.start
      );
    });
  });
}

function _getLineCollisionCeiling({
  line,
  nextLine,
  lineY,
  nextY,
  textStroke,
  hasUnderline,
}: Readonly<LineCollisionOptions>): number | undefined {
  if (line.run.graphemes.length === 0) {
    return undefined;
  }
  const lineBottom =
    getTextBoundsFromRun({
      run: line.run,
      anchor: "start",
      baseline: lineY,
    }).yMax + textStroke;
  const nextTop =
    nextLine && nextLine.run.graphemes.length > 0 && nextY !== undefined
      ? getTextBoundsFromRun({
          run: nextLine.run,
          anchor: "start",
          baseline: nextY,
        }).yMin - textStroke
      : undefined;
  const underlineTop =
    lineY + SENTENCE_UNDERLINE_OFFSET_Y - SENTENCE_UNDERLINE_HALF_STROKE;
  const underlineBottom =
    lineY + SENTENCE_UNDERLINE_OFFSET_Y + SENTENCE_UNDERLINE_HALF_STROKE;
  if (hasUnderline && lineBottom > underlineTop) {
    return underlineTop;
  }
  if (hasUnderline && nextTop !== undefined && underlineBottom > nextTop) {
    return underlineTop;
  }
  if (nextTop !== undefined && lineBottom > nextTop) {
    return nextTop;
  }
  return undefined;
}

function _reduceLineCollisions(
  lines: readonly TextLayoutLine[],
  glyphs: readonly SentenceGlyph[],
  spans: readonly ProseFragmentSpan[],
  slot: WrappedTextSlot,
  showSourceSpans: boolean,
): { collidedTop: number | undefined; lastBottom: number | undefined } {
  const firstBaseline = lines[0].baseline;
  const textStroke = (slot.role.strokeWidth ?? 0) / 2;
  let collidedTop: number | undefined;
  let lastBottom: number | undefined;
  lines.forEach((line, lineIndex) => {
    const lineY = slot.y + line.baseline - firstBaseline;
    const hasUnderline =
      showSourceSpans &&
      _lineHasUnderlinedSpan(
        glyphs.filter((glyph) => {
          return glyph.y === lineY;
        }),
        spans,
      );
    if (hasUnderline) {
      lastBottom =
        lineY + SENTENCE_UNDERLINE_OFFSET_Y + SENTENCE_UNDERLINE_HALF_STROKE;
    }
    const nextLine = lines[lineIndex + 1];
    const nextY = nextLine
      ? slot.y + nextLine.baseline - firstBaseline
      : undefined;
    const ceiling = _getLineCollisionCeiling({
      line,
      nextLine,
      lineY,
      nextY,
      textStroke,
      hasUnderline,
    });
    if (ceiling !== undefined) {
      collidedTop =
        collidedTop === undefined ? ceiling : Math.min(collidedTop, ceiling);
    }
  });
  return { collidedTop, lastBottom };
}

function _getSentenceLineCollisions(
  slot: WrappedTextSlot,
  input: Readonly<Input>,
): { collidedTop: number | undefined; lastBottom: number | undefined } {
  const measured = getStockTextLayoutFromSlot({
    ...slot,
    availableBounds: undefined,
    unsupportedGeometry: undefined,
    unsupportedNeighbors: undefined,
  });
  if (
    !measured.ok ||
    measured.value.profile === "classic" ||
    measured.value.layout.lines.length === 0
  ) {
    return { collidedTop: undefined, lastBottom: undefined };
  }
  const glyphs = getSentenceGlyphsFromMeasuredLayout({
    layout: measured.value.layout,
    sanitized: getSanitizedSentenceFromInput(input),
  });
  return _reduceLineCollisions(
    measured.value.layout.lines,
    glyphs,
    getProseFragmentSpans(input),
    slot,
    input.showSourceSpans,
  );
}

/**
 * Declares the measured source-sentence wrapped slot (`preserveTokens`) for
 * `getProseLedgerTextSlots` and standalone `SentenceSpans` renders.
 */
export function getProseSentenceSlot({
  input,
  theme,
}: Readonly<SentenceSlotOptions>): WrappedTextSlot {
  const sanitized = getSanitizedSentenceFromInput(input);
  const diagnostic = getProseSlotDiagnostic({
    theme,
    neighbor: createProseLedgerNeighbor(
      "sentence.sourceSpans",
      input.showSourceSpans ? "sketch.shape" : "motion.reveal",
    ),
    includeShape: input.showSourceSpans,
  });
  return {
    item: PROSE_LEDGER_ITEM,
    slotId: "sentence",
    fieldPath: ["fragments"],
    tokenPath: "text.graphic.secondary",
    text: sanitized.displayText,
    role: theme.semantic.text.graphic.secondary,
    fontSize: SENTENCE_FONT_SIZE,
    x: SENTENCE_X,
    y: SENTENCE_Y,
    width: SENTENCE_WIDTH,
    maxLines: SENTENCE_MAX_LINES,
    preserveTokens: { lineGap: SENTENCE_LINE_GAP },
    availableBounds: STOCK_TEXT_CANVAS,
    ...diagnostic,
  };
}

/**
 * Checks actual stroked ink clearance across adjacent wrapped sentence lines
 * and, when enabled, against `SourceGlyph` underline paths (`y + 6 ± 0.5`).
 */
export function applyProseSentenceUnderlineBounds(
  slot: WrappedTextSlot,
  input: Readonly<Input>,
): UnderlineCheckResult {
  if (!slot.availableBounds) {
    return { slot, underlinedBottomY: undefined };
  }
  const { collidedTop, lastBottom } = _getSentenceLineCollisions(slot, input);
  if (collidedTop === undefined) {
    return { slot, underlinedBottomY: lastBottom };
  }
  const clampedBottom = Math.min(
    slot.availableBounds.y + slot.availableBounds.height,
    collidedTop,
  );
  return {
    slot: {
      ...slot,
      availableBounds: {
        ...slot.availableBounds,
        height: Math.max(0.01, clampedBottom - slot.availableBounds.y),
      },
    },
    underlinedBottomY: lastBottom,
  };
}
