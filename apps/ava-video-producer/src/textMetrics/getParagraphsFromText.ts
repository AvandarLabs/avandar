import { getSegmentsFromText, type TextSegment } from "./getSegmentsFromText";
import type { TextTransform } from "./textMetrics.types";

/** Paragraph offsets preserve blank hard-break lines for block layout. */
export type TextParagraph = {
  segments: TextSegment[];
  start: number;
  end: number;
};

function _getNormalizedSegments(
  segments: readonly TextSegment[],
): TextSegment[] {
  const normalized = segments.reduce<TextSegment[]>((result, segment) => {
    if (/^\s+$/u.test(segment.text)) {
      const last = result.at(-1);
      if (last?.text === " ") {
        last.end = segment.end;
      } else {
        result.push({ ...segment, text: " " });
      }
    } else {
      result.push({ ...segment });
    }
    return result;
  }, []);
  return normalized.filter((segment, index) => {
    return (
      segment.text !== " " || (index !== 0 && index !== normalized.length - 1)
    );
  });
}

/**
 * Applies the requested whitespace policy with original UTF16 paragraph maps.
 */
export function getParagraphsFromText({
  text,
  normalizeWhitespace,
  textTransform,
}: Readonly<{
  text: string;
  normalizeWhitespace: boolean;
  textTransform?: TextTransform;
}>): TextParagraph[] {
  const segments = getSegmentsFromText(text, textTransform);
  const layoutSegments = normalizeWhitespace
    ? _getNormalizedSegments(segments)
    : segments;
  if (!layoutSegments.length) {
    return [];
  }
  const paragraphs: TextParagraph[] = [
    {
      segments: [],
      start: layoutSegments[0].start,
      end: layoutSegments[0].start,
    },
  ];
  layoutSegments.forEach((segment) => {
    if (/^(?:\r\n|\r|\n)$/u.test(segment.text)) {
      paragraphs.push({ segments: [], start: segment.end, end: segment.end });
    } else {
      const paragraph = paragraphs.at(-1)!;
      paragraph.segments.push(segment);
      paragraph.end = segment.end;
    }
  });
  return paragraphs;
}
