import { isDefined } from "@avandar/utils";
import { getTextLinesFromLayout } from "../../primitives/FitText/wrapTextToLines";
import {
  getRoomyLabelLayout,
  getRoomySizes,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import {
  getPickerGroupsFromInput,
  PICKER_BAY,
  type PickerValueGroup,
} from "./getPickerGroupsFromInput";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { Input } from "./GroupedValuePicker.schema";

/** The groups in their places, and the sizes of the words in them. */
export type PickerBoard = {
  groups: PickerValueGroup[];
  titleSize: FitTextSize;
  wordSize: FitTextSize;
  /** The bottom edge of the lowest bay. */
  bottom: number;
};

/** The words of a bay start and end this far from its sides. */
export const FOOT_WIDTH = 156;
/** Free room under the name of a group. */
export const NAME_GAP = 7;
/** The room under the last line of a bay's words. */
const FOOT_BOTTOM = 10;
/** Between the baselines of two lines, in type sizes. */
const LINE_ADVANCE = 1.3;
/** From the last copy down to the first baseline, in type sizes. */
const FIRST_LINE = 1;
/** Copies move closer together, up to this, before words get smaller. */
const PITCHES = [36, 33, 30, 27];
/** The lowest place a bay may reach, with and without words under the bays. */
const LOWEST = { withWords: 560, alone: 594 };

/** What the winning group says about how often its value was recorded. */
export function getPickerCountText({
  input,
  group,
}: Readonly<{ input: Input; group: PickerValueGroup }>): string {
  return `${group.count} ${input.labels.countUnit}`;
}

/** The value a group stands for, in the input's own words. */
export function getPickerGroupTitle({
  input,
  value,
}: Readonly<{ input: Input; value: number | null }>): string {
  return value === null ? input.labels.missing : String(value);
}

/** The height a wrapped label takes, or undefined if it cannot be set. */
export function getPickerWordsHeight({
  role,
  text,
  fontSize,
}: Readonly<{
  role: ResolvedTypeStyle;
  text: string;
  fontSize: FitTextSize;
}>): number | undefined {
  const layout = getRoomyLabelLayout({
    role,
    text,
    fontSize,
    width: FOOT_WIDTH,
  });
  return (
    layout &&
    ((getTextLinesFromLayout(layout).length - 1) * LINE_ADVANCE + FIRST_LINE) *
      fontSize
  );
}

type BoardOptions = {
  input: Input;
  role: ResolvedTypeStyle;
  titleSize: number;
  wordSize: number;
};
type WordSizes = Pick<PickerBoard, "titleSize" | "wordSize">;

/** The board with its copies and words at given sizes. */
function _getBoard({
  input,
  role,
  pitch,
  titleSize,
  wordSize,
}: Readonly<
  Pick<BoardOptions, "input" | "role"> & WordSizes & { pitch: number }
>): PickerBoard {
  const getHeight = (words: { text: string; fontSize: FitTextSize }) => {
    return getPickerWordsHeight({ role, ...words }) ?? Infinity;
  };
  const groups = getPickerGroupsFromInput(input, {
    pitch,
    getFootHeight: ({ value, count, isWinner }) => {
      const title = getPickerGroupTitle({ input, value });
      const words = `${count} ${input.labels.countUnit}`;
      return (
        getHeight({ text: title, fontSize: titleSize }) +
        (isWinner
          ? NAME_GAP + getHeight({ text: words, fontSize: wordSize })
          : 0) +
        FOOT_BOTTOM
      );
    },
  });
  const bottoms = groups.map(({ y, height }) => {
    return y + height;
  });
  return { groups, titleSize, wordSize, bottom: Math.max(...bottoms) };
}

/** The sizes to try, from the theme's own down to the smallest of each. */
function _getWordSizes({
  titleSize,
  wordSize,
}: Readonly<Pick<BoardOptions, "titleSize" | "wordSize">>): WordSizes[] {
  const titleSizes = getRoomySizes(titleSize);
  const wordSizes = getRoomySizes(wordSize);
  const length = Math.max(titleSizes.length, wordSizes.length);
  return Array.from({ length }, (_, step) => {
    return {
      titleSize: titleSizes[Math.min(step, titleSizes.length - 1)],
      wordSize: wordSizes[Math.min(step, wordSizes.length - 1)],
    };
  });
}

/**
 * Where the groups of a count stand. Bays are as tall as their copies and
 * words need. If that is more than the stage holds, copies move closer
 * together first, and then the words take a smaller step.
 */
export function getPickerBoardFromInput({
  input,
  role,
  ...themeSizes
}: Readonly<BoardOptions>): PickerBoard {
  const boards = _getWordSizes(themeSizes).flatMap((sizes) => {
    return PITCHES.map((pitch) => {
      return _getBoard({ input, role, pitch, ...sizes });
    });
  });
  const fitting = boards.find(({ groups, bottom }) => {
    return bottom <= (groups.length > 1 ? LOWEST.withWords : LOWEST.alone);
  });
  const drawable = boards.filter(({ bottom }) => {
    return Number.isFinite(bottom);
  });
  const board = [fitting, drawable.at(-1), boards.at(-1)].find(isDefined);
  if (!board) {
    throw new Error("A count needs at least one group.");
  }
  return board;
}

/** The groups that hold the highest count. More than one is a tie. */
export function getLeadingGroups(
  groups: readonly PickerValueGroup[],
): PickerValueGroup[] {
  return groups.filter(({ count }) => {
    return count === groups[0].count;
  });
}

/** The middle of the winning bay's top edge, where its line sets out. */
export function getWinnerPort(groups: readonly PickerValueGroup[]): {
  x: number;
  y: number;
} {
  return { x: groups[0].x + PICKER_BAY.width / 2, y: groups[0].y };
}
