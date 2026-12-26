import { getRoomyTypeFromRooms } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { useRoomyType } from "../../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TOTALS } from "../clusterPlaces.constants";
import type { LabelRoom } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Total, TotalTypes } from "./clusterTotals.types";

/** The size that figures are laid out for. */
const FIGURE_SIZE = 28;

/** The room of each figure. */
function _getFigureRooms(totals: readonly Total[]): LabelRoom[] {
  return totals.map(({ value }) => {
    return {
      text: String(value),
      width: TOTALS.figureWidth,
      maxLines: 1,
      y: TOTALS.figureY,
      bottom: TOTALS.figureBottom,
    };
  });
}

/** Sizes that words, figures and units of both totals have room for. */
export function useTotalTypes({
  totals,
  unit,
}: Readonly<{ totals: readonly Total[]; unit: string }>): TotalTypes {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const figureSize = GraphicThemeHooks.useGraphicFontSize("28");
  const { figureWidth, unitGap, wordLines, unitLines } = TOTALS;
  const words = useRoomyType({
    step: "3xs",
    rooms: totals.map((total) => {
      return {
        text: total.words,
        width: total.right - total.wordsX,
        maxLines: wordLines,
        y: TOTALS.wordsTop,
        bottom: TOTALS.wordsBottom,
      };
    }),
  });
  const unitType = useRoomyType({
    step: "3xs",
    rooms: totals.map(({ x, right }) => {
      return {
        text: unit,
        width: right - x - figureWidth - unitGap,
        maxLines: unitLines,
        y: TOTALS.unitTop,
        bottom: TOTALS.unitBottom,
      };
    }),
  });
  const figure = getRoomyTypeFromRooms({
    role,
    themeSize: figureSize,
    usualSize: FIGURE_SIZE,
    rooms: _getFigureRooms(totals),
  });
  return { words, figure, unit: unitType };
}
