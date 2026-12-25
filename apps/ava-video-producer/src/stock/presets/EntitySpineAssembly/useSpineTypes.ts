import { prop } from "@avandar/utils";
import { getRoomyTypeFromRooms } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SPINE_CHIPS, SPINE_ROWS } from "./spineLayout.constants";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./EntitySpineAssembly.schema";
import type { SpineGroup } from "./getSpineGroupsFromInput";

/** The largest value that has room between the name of a row and its ID. */
const MOST_SIZE = 20;
/** The size that the longest number has room for. */
const LEAST_SIZE = 12;

/** One line of figures, as far under its baseline as a chip has room. */
const FIGURES = { y: 0, width: SPINE_CHIPS.room, maxLines: 1 };

/** The size of all copies, and the one size of all sums and missing values. */
export function useSpineTypes({
  groups,
  missingLabel,
}: Readonly<{
  groups: readonly SpineGroup[];
  missingLabel: Input["field"]["missingLabel"];
}>): { copy: RoomyType; value: RoomyType } {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const themeSize = GraphicThemeHooks.useGraphicFontSize("xl");
  const records = groups.flatMap(prop("records"));
  const copy = useRoomyType({
    step: "3xs",
    rooms: records.map(({ value }) => {
      return { ...FIGURES, bottom: 4, text: String(value) };
    }),
  });
  const value = getRoomyTypeFromRooms({
    role,
    themeSize: Math.min(MOST_SIZE, themeSize),
    usualSize: LEAST_SIZE,
    rooms: [
      ...records.map(({ sum }) => {
        return { ...FIGURES, bottom: 12, text: String(sum) };
      }),
      {
        text: missingLabel,
        width: SPINE_ROWS.valueWidth,
        maxLines: 3,
        y: 0,
        bottom: 52,
      },
    ],
  });
  return { copy, value };
}
