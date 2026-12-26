import { getTextLinesFromLayout } from "../../../primitives/FitText/wrapTextToLines";
import { LEAST_LINE_HEIGHT } from "../../../primitives/LabelInRoom/getLeastBottomFromLayout";
import {
  getRoomyLabelLayout,
  getRoomySizes,
} from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { CARD } from "../backfillPlaces.constants";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";

/** What a snapshot is, and what it holds. */
export type CardWords = { title: string; cutoff: string };

/** Where one of the two labels of a card stands. */
type LabelPlace = { y: number; bottom: number };

/** How high both cards are, and where their words stand. */
export type CardLayout = {
  top: number;
  height: number;
  /** The middle of the words, for the total beside them. */
  middle: number;
  fontSize: FitTextSize;
  words: Array<{ title: LabelPlace; cutoff: LabelPlace }>;
};

/** The most lines of each label. */
export const MOST_LINES = 3;
/** The width of the words, up to the total. */
export const WORDS_WIDTH =
  CARD.width - 2 * CARD.padding - CARD.figureWidth - CARD.figureGap;

/** Shares of the type size: over a baseline, under it, and between labels. */
const LETTERS = { above: 0.785, below: 0.25, between: 1.4 };
/** What stays free over and under words that do not need all of the room. */
const AIR = 12;

type Options = {
  role: ResolvedTypeStyle;
  themeSize: number;
  words: readonly CardWords[];
};

/** How far a label's last baseline is under its first, and if it is whole. */
function _measure({
  role,
  fontSize,
  text,
}: Readonly<{
  role: ResolvedTypeStyle;
  fontSize: FitTextSize;
  text: string;
}>): { rise: number; isWhole: boolean } {
  const layout = getRoomyLabelLayout({
    ...{ fontSize, text },
    role: { ...role, letterSpacing: undefined },
    width: WORDS_WIDTH,
    maxLines: MOST_LINES,
  });
  const lines = layout ? getTextLinesFromLayout(layout) : [];
  return {
    rise: Math.max(0, lines.length - 1) * LEAST_LINE_HEIGHT * fontSize,
    isWhole: lines.join(" ") === text.trim().split(/\s+/u).join(" "),
  };
}

/** The words of both cards at one size. */
function _getBlocks({
  role,
  fontSize,
  words,
}: Readonly<Omit<Options, "themeSize"> & { fontSize: FitTextSize }>) {
  return words.map(({ title, cutoff }) => {
    const [first, second] = [title, cutoff].map((text) => {
      return _measure({ role, fontSize, text });
    });
    const { above, below, between } = LETTERS;
    return {
      titleRise: first.rise,
      cutoffRise: second.rise,
      height: first.rise + second.rise + (above + between + below) * fontSize,
      isWhole: first.isWhole && second.isWhole,
    };
  });
}

/**
 * One height and one type size for both cards. The size is the theme's own,
 * or the next smaller one at which the words of both have room.
 */
export function getCardLayoutFromWords({
  themeSize,
  ...options
}: Readonly<Options>): CardLayout {
  const { headroom, footroom, bottom, leastHeight, mostHeight } = CARD;
  const room = mostHeight - headroom - footroom;
  const sizes = getRoomySizes(themeSize);
  const fontSize =
    sizes.find((size) => {
      return _getBlocks({ ...options, fontSize: size }).every(
        ({ height: needed, isWhole }) => {
          return isWhole && needed <= room;
        },
      );
    }) ?? sizes[sizes.length - 1];
  const blocks = _getBlocks({ ...options, fontSize });
  const tallest = Math.max(
    ...blocks.map(({ height: needed }) => {
      return needed;
    }),
  );
  const height = Math.min(
    mostHeight,
    Math.max(leastHeight, tallest + headroom + footroom + AIR),
  );
  const top = bottom - height;
  const middle = (top + headroom + bottom - footroom) / 2;
  return {
    ...{ top, height, middle, fontSize },
    words: blocks.map(({ titleRise, cutoffRise, height: needed }) => {
      const titleY = middle - needed / 2 + LETTERS.above * fontSize;
      const cutoffY = titleY + titleRise + LETTERS.between * fontSize;
      const below = LETTERS.below * fontSize;
      return {
        title: { y: titleY, bottom: titleY + titleRise + below },
        cutoff: { y: cutoffY, bottom: cutoffY + cutoffRise + below },
      };
    }),
  };
}
