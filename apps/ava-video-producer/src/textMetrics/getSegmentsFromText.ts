import type { TextTransform } from "./textMetrics.types";

/** An atomic display group with half-open authored UTF16 offsets. */
export type TextSegment = { text: string; start: number; end: number };
const GRAPHEMES = new Intl.Segmenter("und", { granularity: "grapheme" });
/** Stable admitted-Latin word groups, independent of host ICU tailoring. */
const LATIN_WORDS =
  /[\p{L}\p{Decimal_Number}\p{Mark}_]+(?:(?<=[\p{L}\p{Mark}])['‘’·](?=\p{L})[\p{L}\p{Decimal_Number}\p{Mark}_]+)*/gu;

function _getDisplayFromGrapheme({
  text,
  textTransform,
  isWordStart,
}: Readonly<{
  text: string;
  textTransform: TextTransform;
  isWordStart: boolean;
}>): string {
  if (textTransform === "uppercase") {
    return text.toUpperCase();
  }
  if (textTransform === "lowercase") {
    return text.toLowerCase();
  }
  if (textTransform === "capitalize" && isWordStart) {
    const uppercase = text.toUpperCase();
    // Native CSS capitalize uses simple case mappings, preserving sharp s.
    return Array.from(uppercase).length === 1 ? uppercase : text;
  }
  return text;
}

/**
 * Normalizes intact authored graphemes, then applies default Unicode casing.
 * Case expansions stay atomic for wrapping. Measuring expands their glyphs
 * with the same original offsets. Capitalize changes only Latin word starts and
 * preserves the remaining authored case, including words with apostrophes.
 * Capitalize uses simple mappings. Uppercase permits full case expansion.
 */
export function getSegmentsFromText(
  text: string,
  textTransform: TextTransform = "none",
): TextSegment[] {
  const wordStarts = new Set(
    textTransform === "capitalize"
      ? Array.from(text.matchAll(LATIN_WORDS), (word) => {
          return word.index;
        })
      : [],
  );
  return Array.from(GRAPHEMES.segment(text), ({ segment, index }) => {
    const normalized = segment.normalize("NFC");
    const display = _getDisplayFromGrapheme({
      text: normalized,
      textTransform,
      isWordStart: wordStarts.has(index),
    });
    return {
      text: display.normalize("NFC"),
      start: index,
      end: index + segment.length,
    };
  });
}
