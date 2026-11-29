import { prop } from "@avandar/utils";
import { getPreservedTextLayoutFromText } from "../../../textMetrics/getPreservedTextLayoutFromText";
import { getTextStyleFromTypeStyle } from "../../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { getConservativeWidthFromText } from "../../text/getConservativeWidthFromText";
import {
  SENTENCE_FONT_SIZE,
  SENTENCE_LINE_STEP,
  SENTENCE_WIDTH,
  SENTENCE_X,
  SENTENCE_Y,
} from "./ProseLedgerTextGeometry";
import type {
  TextFontSource,
  TextLayout,
} from "../../../textMetrics/textMetrics.types";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { Input } from "./ProseMeasurementLedger.schema";

export { SENTENCE_FONT_SIZE };

const GRAPHEMES: Intl.Segmenter = new Intl.Segmenter("und", {
  granularity: "grapheme",
});

/** One positioned sentence glyph with original sentence UTF-16 bounds. */
export type SentenceGlyph = {
  text: string;
  x: number;
  y: number;
  start: number;
  width: number;
  end: number;
  source?: TextFontSource;
};

/** Original UTF-16 range for one character in the sanitized sentence. */
type OffsetSpan = {
  displayStart: number;
  displayEnd: number;
  originalStart: number;
  originalEnd: number;
};

/** Whitespace-normalized sentence text paired with original UTF-16 mappings. */
export type SanitizedSentence = {
  originalText: string;
  displayText: string;
  offsets: OffsetSpan[];
};

function _getClassicSentenceGlyphs(sentence: string): SentenceGlyph[] {
  const glyphs: SentenceGlyph[] = [];
  let x = SENTENCE_X;
  let y = SENTENCE_Y;
  Array.from(sentence.matchAll(/\s+|\S+/gu)).forEach((match) => {
    const word = match[0];
    const width = getConservativeWidthFromText({
      text: word,
      fontSize: SENTENCE_FONT_SIZE,
    });
    if (!/^\s+$/u.test(word) && x > SENTENCE_X && x + width > 908) {
      x = SENTENCE_X;
      y += SENTENCE_LINE_STEP;
    }
    Array.from(GRAPHEMES.segment(word)).forEach(({ segment, index }) => {
      const text = /^\s+$/u.test(segment) ? " " : segment;
      const advance = getConservativeWidthFromText({
        text,
        fontSize: SENTENCE_FONT_SIZE,
      });
      if (x + advance > 908) {
        x = SENTENCE_X;
        y += SENTENCE_LINE_STEP;
      }
      glyphs.push({
        text,
        x,
        y,
        start: match.index + index,
        end: match.index + index + segment.length,
        width: advance,
      });
      x += advance;
    });
  });
  return glyphs;
}

function _mapRangeToOriginal(
  offsets: readonly OffsetSpan[],
  displayStart: number,
  displayEnd: number,
): { start: number; end: number } {
  const first = offsets.find((entry) => {
    return entry.displayEnd > displayStart;
  });
  const last = [...offsets].reverse().find((entry) => {
    return entry.displayStart < displayEnd;
  });
  return {
    start: first ? first.originalStart : displayStart,
    end: last ? last.originalEnd : displayEnd,
  };
}

/**
 * Replaces sentence whitespace graphemes with plain spaces while retaining
 * exact half-open UTF-16 source ranges for `ProseMeasurementLedger`.
 */
export function getSanitizedSentenceFromInput(
  input: Readonly<Input>,
): SanitizedSentence {
  const originalText = input.fragments.map(prop("text")).join("");
  const offsets: OffsetSpan[] = [];
  let displayText = "";
  Array.from(GRAPHEMES.segment(originalText)).forEach(({ segment, index }) => {
    const replacement = /^\s+$/u.test(segment) ? " " : segment;
    const displayStart = displayText.length;
    displayText = `${displayText}${replacement}`;
    offsets.push({
      displayStart,
      displayEnd: displayText.length,
      originalStart: index,
      originalEnd: index + segment.length,
    });
  });
  return { originalText, displayText, offsets };
}

/**
 * Extracts positioned sentence glyphs from one complete measured `TextLayout`,
 * preserving original UTF-16 ranges, NFC normalization, and case expansions.
 */
export function getSentenceGlyphsFromMeasuredLayout({
  layout,
  sanitized,
}: Readonly<{
  layout: Readonly<TextLayout>;
  sanitized: Readonly<SanitizedSentence>;
}>): SentenceGlyph[] {
  const firstBaseline = layout.lines[0]?.baseline ?? 0;
  return layout.lines.flatMap((line) => {
    const lineY = SENTENCE_Y + line.baseline - firstBaseline;
    return line.run.graphemes.map((grapheme) => {
      const range = _mapRangeToOriginal(
        sanitized.offsets,
        grapheme.start,
        grapheme.end,
      );
      return {
        text: grapheme.text,
        x: SENTENCE_X + grapheme.x,
        y: lineY,
        start: range.start,
        end: range.end,
        width: grapheme.advance,
        source: grapheme.source,
      };
    });
  });
}

/**
 * Computes UTF-16 positioned sentence glyphs for `ProseMeasurementLedger`.
 * Curated themes measure complete line runs via
 * `getPreservedTextLayoutFromText`; classic themes and un-themed calls retain
 * frozen conservative widths.
 */
export function getSentenceGlyphsFromInput(
  input: Readonly<Input>,
  theme?: Readonly<ResolvedVideoTheme>,
): SentenceGlyph[] {
  const sanitized = getSanitizedSentenceFromInput(input);
  if (!theme) {
    return _getClassicSentenceGlyphs(sanitized.originalText);
  }
  const resolved = getTextStyleFromTypeStyle({
    role: theme.semantic.text.graphic.secondary,
    sizePx: SENTENCE_FONT_SIZE,
    defaultLineHeight: SENTENCE_LINE_STEP / SENTENCE_FONT_SIZE,
  });
  if (!resolved.ok || resolved.value.profile === "classic") {
    return _getClassicSentenceGlyphs(sanitized.originalText);
  }
  const measured = getPreservedTextLayoutFromText({
    text: sanitized.displayText,
    style: { ...resolved.value, lineHeight: SENTENCE_LINE_STEP },
    constraints: {
      width: SENTENCE_WIDTH,
      maxLines: 20,
      preserveTokens: true,
    },
  });
  if (!measured.ok) {
    return [];
  }
  return getSentenceGlyphsFromMeasuredLayout({
    layout: measured.value,
    sanitized,
  });
}
