import { expandMacrosInRawSegment } from "@utils/dates/date-utils/formatPatternConstants.ts";

/** Public type for format segment. */
export type FormatSegment =
  | { kind: "literal"; text: string }
  | { kind: "pattern"; text: string };

const FORMAT_SEGMENT_REGEX = /\[[^\]]*(?:\]|$)|[^[]+/g;

/**
 * Splits on `[` … `]` pairs (dayjs / moment style). Text inside brackets is
 * literal. `L` macros run only on pattern segments.
 */
export function parseFormatSegments(format: string): FormatSegment[] {
  const rawSegments = format.match(FORMAT_SEGMENT_REGEX) ?? [];
  return rawSegments.map((segment): FormatSegment => {
    if (segment.startsWith("[")) {
      const text = segment.endsWith("]")
        ? segment.slice(1, -1)
        : segment.slice(1);
      return { kind: "literal", text };
    }
    return { kind: "pattern", text: expandMacrosInRawSegment(segment) };
  });
}
