import { getTextLinesFromLayout } from "../../../primitives/FitText/wrapTextToLines";
import { getLetterReachFromLayout } from "../../../primitives/LabelInRoom/getLetterReachFromLayout";
import { getRoomyLabelSlot } from "../../../primitives/LabelInRoom/getRoomyLabelSlot";
import { getSlotWithRoomForSpacing } from "../../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { getTextFitInsideOwnBounds } from "../../../textFit/getTextFitInsideOwnBounds";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";

/** Labels under each other in one column, such as a name and its unit. */
export type StackedWords = {
  texts: readonly string[];
  width: number;
  fontSize: FitTextSize;
  /** The theme's type style. */
  role: ResolvedTypeStyle;
};

/** Where the labels stand between two heights. */
export type StackRoom = {
  top: number;
  bottom: number;
  /** Up on its upper edge, in the middle, or down on its lower edge. */
  align: "top" | "middle" | "bottom";
};

/** One label's first baseline, and where the room under it ends. */
export type StackedLabel = { text: string; y: number; bottom: number };

/** Labels in their places. */
export type PlacedStack = {
  labels: StackedLabel[];
  /** Halfway from the top of the first line to the last baseline. */
  middle: number;
};

/** The most lines one label is measured on. */
export const MOST_LINES = 8;
/** A height with room on the stage for many lines over and under it. */
const MEASURED_AT = 100;
/** Lines are never set closer than this, unless the theme says so. */
const LEAST_LINE_HEIGHT = 1.3;
/** The height of capitals and figures, as a share of the type size. */
export const CAP_HEIGHT = 0.72;

/** A label as `LabelInRoom` breaks it, with room for all lines or for few. */
function _getLayout({
  bottom,
  role,
  ...label
}: Readonly<Omit<StackedWords, "texts"> & StackedLabel>):
  | StockTextLayout
  | undefined {
  const slot = getRoomyLabelSlot({
    ...label,
    x: 0,
    maxLines: MOST_LINES,
    bottom,
    // Where lines break does not depend on how far apart they are.
    role: { ...role, lineHeight: LEAST_LINE_HEIGHT },
    item: "word-stack",
    fit: { slotId: "word-stack", fieldPath: [] },
  });
  const measured = getTextFitInsideOwnBounds(
    getSlotWithRoomForSpacing({ slot, bottom }),
  );
  return measured.ok ? measured.value : undefined;
}

type Measured = {
  numLines: number[];
  above: number;
  below: number;
  isWhole: boolean;
};

function _measure({
  texts,
  bottom,
  ...words
}: Readonly<StackedWords & { bottom: number }>): Measured {
  const layouts = texts.map((text) => {
    return _getLayout({ ...words, text, y: MEASURED_AT, bottom });
  });
  const reaches = layouts.map((layout) => {
    return layout && getLetterReachFromLayout(layout);
  });
  return {
    numLines: reaches.map((reach) => {
      return reach?.numLines ?? MOST_LINES;
    }),
    above: reaches[0]?.above ?? words.fontSize,
    below: reaches[reaches.length - 1]?.below ?? 0,
    isWhole: layouts.every((layout, index) => {
      const authored = texts[index].trim().split(/\s+/u).join(" ");
      return layout && getTextLinesFromLayout(layout).join(" ") === authored;
    }),
  };
}

/** From the first baseline to the last one. */
function _getRise({
  numLines,
  advance,
  fontSize,
}: Readonly<{ numLines: number[]; advance: number; fontSize: number }>) {
  const numAdvances = numLines.reduce((sum, count) => {
    return sum + count - 1;
  }, 0);
  const between = Math.max(advance, LEAST_LINE_HEIGHT * fontSize);
  return numAdvances * advance + (numLines.length - 1) * between;
}

/** How high some labels are at the closest, and whether all words are whole. */
export function getStackSize(words: Readonly<StackedWords>): {
  height: number;
  isWhole: boolean;
} {
  const { fontSize, role } = words;
  const { numLines, above, below, isWhole } = _measure({
    ...words,
    bottom: -Infinity,
  });
  const { lineHeight = LEAST_LINE_HEIGHT } = role;
  const advance = Math.min(lineHeight, LEAST_LINE_HEIGHT) * fontSize;
  return {
    height: above + _getRise({ numLines, advance, fontSize }) + below,
    isWhole,
  };
}

/**
 * Where each label of a stack stands. The lines are as far apart as the theme
 * says and the room allows. Letters that the theme sets apart take more lines
 * if there is room for them, and otherwise move closer.
 */
export function getWordStack({
  room: { top, bottom, align },
  ...words
}: Readonly<StackedWords & { room: StackRoom }>): PlacedStack {
  const { texts, fontSize, role } = words;
  const least = LEAST_LINE_HEIGHT * fontSize;
  const height = bottom - top;
  const spaced = _measure({ ...words, bottom: Infinity });
  const hasRoom =
    spaced.above +
      _getRise({ ...spaced, advance: least, fontSize }) +
      spaced.below <=
    height;
  const measured = hasRoom ? spaced : _measure({ ...words, bottom: -Infinity });
  const { numLines, above, below } = measured;
  const numAdvances =
    numLines.reduce((sum, count) => {
      return sum + count;
    }, 0) - 1;
  const widest = (height - above - below) / Math.max(1, numAdvances);
  const advance = Math.min(
    (role.lineHeight ?? LEAST_LINE_HEIGHT) * fontSize,
    Math.max(least, widest),
  );
  const between = Math.max(advance, least);
  const rise = _getRise({ numLines, advance, fontSize });
  const lowest = bottom - below - rise;
  const middle = (top + bottom + CAP_HEIGHT * fontSize - rise) / 2;
  const wanted = { top: top + above, middle, bottom: lowest }[align];
  const first = Math.max(top + above, Math.min(lowest, wanted));
  return {
    middle: first + (rise - CAP_HEIGHT * fontSize) / 2,
    labels: texts.map((text, index) => {
      const y = numLines.slice(0, index).reduce((sum, count) => {
        return sum + (count - 1) * advance + between;
      }, first);
      return { text, y, bottom: y + (numLines[index] - 1) * advance + below };
    }),
  };
}

/**
 * Whether every label of a stack is painted. A label that would leave the
 * stage with its letters set apart is refused, even if closer letters fit.
 */
export function isStackPainted({
  room,
  ...words
}: Readonly<StackedWords & { room: StackRoom }>): boolean {
  return getWordStack({ ...words, room }).labels.every((label) => {
    return _getLayout({ ...words, ...label }) !== undefined;
  });
}
