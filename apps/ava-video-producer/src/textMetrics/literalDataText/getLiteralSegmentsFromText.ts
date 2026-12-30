import { getSegmentsFromText } from "../getSegmentsFromText";
import type { TextSegment } from "../getSegmentsFromText";

const WHITESPACE_MARKS: Readonly<Record<string, string>> = {
  " ": "·",
  "\t": "⇥",
  "\n": "↵",
  "\r": "␍",
};
/** An intact NFC display group retains its complete raw UTF16 source range. */
export type LiteralTextSegment = TextSegment & { isWhitespace: boolean };

/**
 * Exact data deliberately bypasses role casing. CRLF remains one source group
 * while painting both control markers. Whitespace with attached combining
 * marks stays intact, so unsupported shaping fails instead of detaching marks.
 */
export function getLiteralSegmentsFromText(text: string): LiteralTextSegment[] {
  return getSegmentsFromText(text).map((segment) => {
    const isWhitespace = /\s/u.test(segment.text);
    return {
      ...segment,
      isWhitespace,
      text: isWhitespace
        ? segment.text.replace(/\s/gu, (character) => {
            return WHITESPACE_MARKS[character] ?? "␣";
          })
        : segment.text,
    };
  });
}
