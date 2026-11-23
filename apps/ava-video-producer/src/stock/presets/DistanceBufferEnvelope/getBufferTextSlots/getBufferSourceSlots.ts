import {
  getGeospatialLabelSlot,
  getGeospatialRawSlot,
} from "../../geospatial/geospatialTextSlots";
import { getBufferDistance } from "../getBufferDistance";
import { getBufferResultSlots } from "./getBufferResultSlots";
import { BUFFER_ITEM_ID as ITEM } from "./getBufferTextSlots.constants";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  SingleLineTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../DistanceBufferEnvelope.schema";

function _sourceRawSlot(
  theme: ResolvedVideoTheme,
  index: number,
  field: string,
  text: string,
  x: number,
  width: number,
  anchor?: "end",
): SingleLineTextSlot {
  return getGeospatialRawSlot(theme, {
    item: ITEM,
    slotId: `locations.${index}.${field}`,
    fieldPath:
      field === "distance" ? ["locations", index, "x"] : ["locations", index],
    text,
    x,
    y: 282 + index * 48,
    width,
    anchor,
    inheritedFamily: true,
    availableBounds: { x: 440, y: 0, width: 238, height: 600 },
  });
}

/** Declares one complete source row and its qualifying result slots. */
export function getBufferSourceSlots(
  input: Input,
  theme: ResolvedVideoTheme,
  index: number,
): TextSlot[] {
  const location = input.locations[index];
  const label = getGeospatialLabelSlot.bind(null, theme, ITEM);
  return [
    _sourceRawSlot(theme, index, "number", String(index + 1), 440, 238),
    {
      ...label(
        ["locations", index, "label"],
        location.label,
        466,
        282 + index * 48,
        140,
        12,
        3,
      ),
      availableBounds: { x: 466, y: 0, width: 140, height: 600 },
    },
    ...(input.showDistances
      ? [
          _sourceRawSlot(
            theme,
            index,
            "distance",
            String(Number(getBufferDistance(input, location).toPrecision(4))),
            670,
            238,
            "end",
          ),
        ]
      : []),
    ...getBufferResultSlots(input, theme, index),
  ];
}
