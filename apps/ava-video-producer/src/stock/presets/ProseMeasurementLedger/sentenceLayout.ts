import type { Input } from "./ProseMeasurementLedger.schema";

/** Authored fixed font size of the measured source sentence run. */
export const SENTENCE_FONT_SIZE = 16;
/** Left origin of the measured source sentence and top headings. */
export const SENTENCE_X = 52;
/** Alphabetic baseline of the first line of the source sentence. */
export const SENTENCE_Y = 172;
/** Authored wrapping width of the source sentence (908 - 52). */
export const SENTENCE_WIDTH = 856;
/** Fixed baseline step between wrapped lines of the source sentence. */
export const SENTENCE_LINE_STEP = 25;
/** Fixed gap beyond `SENTENCE_FONT_SIZE` yielding `SENTENCE_LINE_STEP`. */
export const SENTENCE_LINE_GAP = SENTENCE_LINE_STEP - SENTENCE_FONT_SIZE;
/** The most lines of the sentence that leave room for the cards under it. */
export const SENTENCE_MAX_LINES = 3;
/** From a line's baseline to the marks under it, clear of any descender. */
export const MARK_OFFSET_Y = 8;
/** Fragment enriched with half-open sentence UTF-16 content span bounds. */
export type ProseFragmentSpan = Input["fragments"][number] & {
  start: number;
  end: number;
};

/** Computes each fragment's sentence-wide UTF-16 content range in order. */
export function getProseFragmentSpans(
  input: Readonly<Input>,
): ProseFragmentSpan[] {
  let offset = 0;
  return input.fragments.map((fragment) => {
    const start = offset + fragment.contentStart;
    const end = offset + fragment.contentEnd;
    offset += fragment.text.length;
    return { ...fragment, start, end };
  });
}
