import { prop } from "@avandar/utils";
import { cacheByOwnerAndContent } from "../../../caching/cacheByOwnerAndContent/cacheByOwnerAndContent";
import { getTextLinesFromLayout } from "../../FitText/wrapTextToLines";
import {
  getRoomyLabelLayout,
  getRoomySizes,
} from "../../RoomyLabel/roomyLabelHelpers";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../FitText/wrapTextToLines";

/** Labels under each other in one place, and side by side in every row. */
export type LabelStack = {
  rows: ReadonlyArray<readonly string[]>;
  /** The width of each label. */
  width: number;
  /** The first baseline for letters of the usual size. */
  y: number;
  /** Where the room of the whole stack ends. */
  bottom: number;
};

/** The room of one row, for `LabelInRoom`. */
export type LabelStackRoom = {
  y: number;
  width: number;
  maxLines: number;
  bottom: number;
  fontSize: FitTextSize;
};

/** The size a stack is laid out for. Larger letters start lower. */
const USUAL_SIZE = 14;
/** Lines closer than this only stand where the theme itself asks for them. */
const LEAST_LINE_HEIGHT = 1.3;
/** How far letters may hang under their last baseline, in type sizes. */
const DEPTH = 0.3;
/** The least distance from one label to the next, in type sizes. */
const ROW_STEP = 1.15;
const MOST_LINES = 8;

type Options = { role: ResolvedTypeStyle; stack: LabelStack };

/** How many lines each row takes, and whether all words stay whole. */
function _measure({
  role,
  stack: { rows, width },
  fontSize,
}: Readonly<Options & { fontSize: FitTextSize }>): {
  numLines: number[];
  isWhole: boolean;
} {
  const labels = rows.map((texts) => {
    return texts.map((text) => {
      const words = text.trim().split(/\s+/u).join(" ");
      const layout = getRoomyLabelLayout({ text, width, role, fontSize });
      const lines = layout ? getTextLinesFromLayout(layout) : undefined;
      return {
        numLines: words === "" ? 0 : (lines?.length ?? MOST_LINES),
        isWhole: words === "" || lines?.join(" ") === words,
      };
    });
  });
  return {
    numLines: labels.map((row) => {
      return Math.max(...row.map(prop("numLines")));
    }),
    isWhole: labels.flat().every(prop("isWhole")),
  };
}

/** The rows of one stack at one size, and whether they need no squeezing. */
function _arrange({
  role,
  stack,
  fontSize,
}: Readonly<Options & { fontSize: FitTextSize }>): {
  rooms: LabelStackRoom[];
  isFitting: boolean;
} {
  const { numLines, isWhole } = _measure({ role, stack, fontSize });
  const first = stack.y + Math.max(0, fontSize - USUAL_SIZE);
  const room = stack.bottom - first - DEPTH * fontSize;
  const numSteps = Math.max(
    0,
    numLines.reduce((sum, lines) => {
      return sum + lines;
    }, -1),
  );
  // A single line has no step. It only needs room for its descenders.
  const freeStep = numSteps === 0 ? room : room / numSteps;
  const { lineHeight = LEAST_LINE_HEIGHT } = role;
  const leastStep = fontSize * Math.min(lineHeight, LEAST_LINE_HEIGHT);
  const lineStep = Math.max(
    leastStep,
    Math.min(fontSize * lineHeight, freeStep),
  );
  const rowStep = Math.max(lineStep, ROW_STEP * fontSize);
  const getRowY = (row: number): number => {
    return numLines.slice(0, row).reduce((y, lines) => {
      return lines === 0 ? y : y + (lines - 1) * lineStep + rowStep;
    }, first);
  };
  return {
    rooms: numLines.map((lines, row) => {
      const y = getRowY(row);
      const last = y + Math.max(0, lines - 1) * lineStep;
      return {
        y,
        width: stack.width,
        maxLines: MOST_LINES,
        bottom: last + DEPTH * fontSize,
        fontSize,
      };
    }),
    isFitting: isWhole && freeStep >= (numSteps === 0 ? 0 : leastStep),
  };
}

/** Every stack at one size, and whether all of them fit. */
function _arrangeAll({
  stacks,
  ...options
}: Readonly<
  Omit<Options, "stack"> & {
    stacks: readonly LabelStack[];
    fontSize: FitTextSize;
  }
>): { rooms: LabelStackRoom[][]; isFitting: boolean } {
  const arranged = stacks.map((stack) => {
    return _arrange({ ...options, stack });
  });
  return {
    rooms: arranged.map(prop("rooms")),
    isFitting: arranged.every(prop("isFitting")),
  };
}

type StacksInput = { themeSize: number; stacks: readonly LabelStack[] };

/** Every frame asks for the rooms of the same labels, so they are kept. */
const findStackRooms = cacheByOwnerAndContent(
  (
    role: ResolvedTypeStyle,
    { themeSize, stacks }: StacksInput,
  ): LabelStackRoom[][] => {
    const sizes = getRoomySizes(themeSize);
    const fitting = sizes
      .map((fontSize) => {
        return _arrangeAll({ role, stacks, fontSize });
      })
      .find(prop("isFitting"));
    // Without room for the theme's letter spacing, `LabelInRoom` moves letters
    // closer. The lines are then those of the unspaced words.
    return (
      fitting ??
      _arrangeAll({
        role: { ...role, letterSpacing: undefined },
        stacks,
        fontSize: sizes[sizes.length - 1],
      })
    ).rooms;
  },
);

/**
 * The rooms of labels that stand under each other without a gap, however many
 * lines each one takes. All stacks share one size: the largest one up to the
 * theme's own that keeps every word whole and every stack in its place.
 */
export function getLabelStackRooms({
  role,
  ...input
}: Readonly<StacksInput & { role: ResolvedTypeStyle }>): LabelStackRoom[][] {
  return findStackRooms(role, input);
}
