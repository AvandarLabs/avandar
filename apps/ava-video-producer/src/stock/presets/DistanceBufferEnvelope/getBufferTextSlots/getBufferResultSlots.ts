import { propEq } from "@avandar/utils";
import {
  getGeospatialLabelSlot,
  getGeospatialRawSlot,
  getGeospatialTextPaint,
} from "../../geospatial/geospatialTextSlots";
import { getBufferIncludedLocations } from "../getBufferIncludedLocations";
import { getBufferResultPoint } from "../getBufferMapGeometry";
import { BUFFER_ITEM_ID as ITEM } from "./getBufferTextSlots.constants";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  SingleLineTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../DistanceBufferEnvelope.schema";

function _keySlot(
  theme: ResolvedVideoTheme,
  index: number,
  ledgerIndex: number,
): SingleLineTextSlot {
  const { x, y: centerY } = getBufferResultPoint(ledgerIndex);
  const slot = getGeospatialRawSlot(theme, {
    item: ITEM,
    slotId: `locations.${index}.key`,
    fieldPath: ["locations", index],
    text: String(index + 1),
    x,
    y: centerY + 4,
    width: 16,
    anchor: "middle",
    inheritedFamily: true,
  });
  const paint = getGeospatialTextPaint(slot);
  const extent = paint
    ? Math.max(Math.abs(paint.xMin - x), Math.abs(paint.xMax - x))
    : 8;
  const vertical = Math.sqrt(Math.max(0, 64 - extent * extent));
  return {
    ...slot,
    availableBounds: {
      x: x - 8,
      y: centerY - vertical,
      width: 16,
      height: vertical * 2,
    },
  };
}

/** Declares a qualifying result label and its landed source key. */
export function getBufferResultSlots(
  input: Input,
  theme: ResolvedVideoTheme,
  index: number,
): TextSlot[] {
  const ledgerIndex = getBufferIncludedLocations(input).findIndex(
    propEq("index", index),
  );
  if (ledgerIndex < 0) {
    return [];
  }
  return [
    {
      ...getGeospatialLabelSlot(
        theme,
        ITEM,
        ["locations", index, "result"],
        input.locations[index].label,
        720,
        282 + ledgerIndex * 48,
        200,
        12,
        3,
      ),
      fieldPath: ["locations", index, "label"],
      availableBounds: {
        x: 708,
        y: 0,
        width: 222,
        height: 600,
      },
    },
    _keySlot(theme, index, ledgerIndex),
  ];
}
