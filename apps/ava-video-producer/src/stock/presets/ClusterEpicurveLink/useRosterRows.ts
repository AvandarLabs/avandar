import {
  FIT_TEXT_SIZES,
  getTextLinesFromLayout,
} from "../../primitives/FitText/wrapTextToLines";
import { getRoomyLabelLayout } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ROSTER } from "./clusterPlaces.constants";
import type { Input } from "./ClusterEpicurveLink.schema";

/** Names on more lines than this need taller rows. */
const USUAL_LINES = 2;

/** Where the rows of the list stand. */
export type RosterRows = {
  /** The top of the first one. */
  y: number;
  /** The height of each. */
  height: number;
};

/**
 * Rows in which the longest name has room. The list starts beside the map, and
 * higher up only when tall rows would not end on the stage.
 */
export function useRosterRows(cases: Input["cases"]): RosterRows {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { nameWidth, rowHeight, tallRowHeight, bottom } = ROSTER;
  const isLong = cases.some(({ label }) => {
    const layout = getRoomyLabelLayout({
      role: { ...role, letterSpacing: undefined },
      fontSize: FIT_TEXT_SIZES[0],
      text: label,
      width: nameWidth,
    });
    return layout && getTextLinesFromLayout(layout).length > USUAL_LINES;
  });
  const height = isLong ? tallRowHeight : rowHeight;
  return { height, y: Math.min(ROSTER.y, bottom - cases.length * height) };
}
