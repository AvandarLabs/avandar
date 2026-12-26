import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { getLastLineDepthFromLayout } from "../../../primitives/LabelInRoom/getLastLineDepthFromLayout";
import {
  getRoomyLabelLayout,
  getRoomySizes,
} from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PRINT } from "../classroomRoom.constants";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";

/** One size of the words on the board. */
export type BoardPrint = {
  fontSize: FitTextSize;
  /** The first baseline. */
  y: number;
  maxLines: number;
};

/** The height of capitals, so that every size starts at the same top. */
const CAPITALS = 0.71;
/** The first baseline of the words in the size the board is laid out for. */
const USUAL_BASELINE = 125;
/** Large print never needs more lines than this. */
const LARGE_LINES = 3;
const USUAL_LINES = 4;
/** Large print is at least this much larger than the usual words. */
const LEAST_GROWTH = 1.5;
/** The distance of lines in large print, or less if a theme sets less. */
const LARGE_LINE_HEIGHT = 1.3;

function _getFirstBaseline(fontSize: number): number {
  return PRINT.top + CAPITALS * fontSize;
}

/** Whether some words in one size end above the lower edge of the board. */
function _isFitting({
  text,
  fontSize,
  role,
}: Readonly<{
  text: string;
  fontSize: FitTextSize;
  role: ResolvedTypeStyle;
}>): boolean {
  const layout = getRoomyLabelLayout({
    text,
    fontSize,
    role,
    width: PRINT.width,
    maxLines: LARGE_LINES,
  });
  return (
    layout !== undefined &&
    _getFirstBaseline(fontSize) +
      getLastBaselineRise(layout) +
      getLastLineDepthFromLayout(layout) <=
      PRINT.bottom
  );
}

/** The largest of some sizes that the board has room for, or the smallest. */
function _getLargeSize({
  text,
  mostSize,
  role,
}: Readonly<{
  text: string;
  mostSize: number;
  role: ResolvedTypeStyle;
}>): FitTextSize {
  const sizes = getRoomySizes(mostSize);
  // Lines may move together before the letters have to get smaller.
  const lineHeight = Math.min(
    role.lineHeight ?? LARGE_LINE_HEIGHT,
    LARGE_LINE_HEIGHT,
  );
  return (
    sizes.find((fontSize) => {
      return _isFitting({ text, fontSize, role: { ...role, lineHeight } });
    }) ?? sizes[sizes.length - 1]
  );
}

/**
 * The words on the board in their usual size and in large print. Large print
 * takes the largest size of the theme that the board has room for. The growth
 * is measured from the size that is seen first.
 */
export function useBoardPrint(
  text: string,
): Readonly<{ usual: BoardPrint; large: BoardPrint; growth: number }> {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const themeSize = GraphicThemeHooks.useGraphicFontSize("6xl");
  const { width, bottom } = PRINT;
  const room = { text, width, bottom, maxLines: USUAL_LINES };
  const { fontSize: usualSize } = useRoomyType({
    step: "xs",
    rooms: [{ ...room, y: USUAL_BASELINE }],
  });
  const leastSize = Math.ceil(usualSize * LEAST_GROWTH);
  const largeSize = _getLargeSize({
    text,
    role,
    mostSize: Math.max(themeSize, leastSize),
  });
  return {
    usual: {
      fontSize: usualSize,
      y: _getFirstBaseline(usualSize),
      maxLines: USUAL_LINES,
    },
    large: {
      fontSize: largeSize,
      y: _getFirstBaseline(largeSize),
      maxLines: LARGE_LINES,
    },
    growth: Math.max(largeSize / usualSize, LEAST_GROWTH),
  };
}
