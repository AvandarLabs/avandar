import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { getRoomyLabelLayout } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";

/** Where the words of a bubble or note stand, and how large they are. */
type WordsColumn = {
  /** The left edge of the words. */
  x: number;
  /** The highest first baseline, for as many lines as there may be. */
  y: number;
  /** The width of the column. */
  width: number;
  /** The size of the letters. */
  fontSize: FitTextSize;
  /** The most lines the box has room for. */
  maxLines: number;
  /** None: the box around them is what may not be left. */
  bottom: number;
};

/** The column of the words inside their bubble or note. */
export const WORDS: WordsColumn = {
  x: 330,
  y: 50,
  width: 550,
  fontSize: 18,
  maxLines: 3,
  bottom: Number.POSITIVE_INFINITY,
};

/** The baseline that puts a single line in the middle of its box. */
const MIDDLE = 81;

/** The first baseline that centers the words from top to bottom. */
export function useWordsBaseline(text: string): number {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const layout = getRoomyLabelLayout({ ...WORDS, text, role });
  const rise = layout ? getLastBaselineRise(layout) : Number.POSITIVE_INFINITY;
  return Math.max(WORDS.y, MIDDLE - rise / 2);
}
