import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";

/** The part of the stage that the sections and the table share. */
export const STAGE = {
  /** Where the sections start. */
  left: 52,
  /** Where the table ends. */
  right: 908,
  /** The highest a caption can stand. */
  top: 96,
  /** The lowest a section can reach. */
  bottom: 560,
};

/** The least distance between the sections and the table. */
export const GUTTER = 28;

/** What keeps the first line, and its value's way, clear of the row. */
export const HEADING_GAP = 11;

/** The line height that text keeps room for, as a part of the type size. */
export const LINE = 1.3;

type GetTypeMetricsResult = {
  /** Half the height of the box around a value on one line. */
  half: number;
  /** From one line of a section to the next. */
  pitch: number;
  /** Between a field's name and what is said about it. */
  gap: number;
  /** Between a box and the words in it. */
  boxPad: number;
  /** Between a cell and the words in it. */
  cellPad: number;
};

/** The distances that follow the type size of the sections and the table. */
export function getTypeMetrics(fontSize: FitTextSize): GetTypeMetricsResult {
  const half = fontSize / 2 + 4;
  return {
    half,
    pitch: 2 * half + 5,
    gap: 0.45 * fontSize,
    boxPad: fontSize / 2,
    cellPad: fontSize / 2 + 6,
  };
}
