/** A stretch of a value as it is painted. */
export type PreviewSpan = { text: string; isMark: boolean };

const GRAPHEMES = new Intl.Segmenter("und", { granularity: "grapheme" });
/** Tabs and line breaks, which are marked wherever they stand. */
const CONTROL_MARKS: Readonly<Record<string, string>> = {
  "\t": "⇥",
  "\n": "↵",
  "\r": "␍",
};
const BLANK_MARK = "·";

/**
 * A preview value as `PreviewLiteralValue` paints it: a mark for every tab and
 * line break and for every blank before the first or after the last character.
 * Spaces between words stay spaces. Every mark is as long as the character it
 * stands for, so offsets into the value hold for the painted text too.
 */
export function getPreviewDisplayFromValue(value: string): PreviewSpan[] {
  const segments = Array.from(GRAPHEMES.segment(value));
  const start = value.length - value.trimStart().length;
  const end = value.trimEnd().length;
  return segments
    .map(({ segment, index }) => {
      const isBlank = /^\s+$/u.test(segment);
      const isEdge = index < start || index >= end;
      const isControl = /[\t\n\r]/.test(segment);
      const isMark = isBlank && (isEdge || isControl);
      const text = isMark
        ? segment.replace(/\s/gu, (character) => {
            return CONTROL_MARKS[character] ?? BLANK_MARK;
          })
        : segment;
      return { text, isMark };
    })
    .reduce<PreviewSpan[]>((spans, span) => {
      const last = spans.at(-1);
      return last?.isMark === span.isMark
        ? [...spans.slice(0, -1), { ...last, text: last.text + span.text }]
        : [...spans, span];
    }, []);
}
