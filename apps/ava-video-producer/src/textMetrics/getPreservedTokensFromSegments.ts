import type { TextSegment } from "./getSegmentsFromText";
/**
 * Groups mapped label graphemes into words with their authored trailing space.
 */
export function getPreservedTokensFromSegments(
  segments: readonly TextSegment[],
): TextSegment[][] {
  return segments.reduce<TextSegment[][]>((tokens, segment) => {
    const last = tokens.at(-1);
    const isWhitespace = /^\s+$/u.test(segment.text);
    const hasTrailingWhitespace = last?.some(({ text }) => {
      return /^\s+$/u.test(text);
    });
    if (last && (isWhitespace || !hasTrailingWhitespace)) {
      last.push(segment);
    } else {
      tokens.push([segment]);
    }
    return tokens;
  }, []);
}
