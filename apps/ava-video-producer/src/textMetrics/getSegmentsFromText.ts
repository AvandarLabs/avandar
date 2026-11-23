/** NFC layout input with half-open authored UTF16 offsets. */
export type TextSegment = { text: string; start: number; end: number };
const GRAPHEMES = new Intl.Segmenter("und", { granularity: "grapheme" });

/** Normalizes each intact grapheme while preserving the original source map. */
export function getSegmentsFromText(text: string): TextSegment[] {
  return Array.from(GRAPHEMES.segment(text), ({ segment, index }) => {
    return {
      text: segment.normalize("NFC"),
      start: index,
      end: index + segment.length,
    };
  });
}
