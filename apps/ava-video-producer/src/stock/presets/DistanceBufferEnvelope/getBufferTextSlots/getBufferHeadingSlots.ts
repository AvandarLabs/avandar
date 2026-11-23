import {
  getGeospatialLabelSlot,
  getGeospatialRawSlot,
} from "../../geospatial/geospatialTextSlots";
import { getBufferIncludedLocations } from "../getBufferIncludedLocations";
import { BufferMapClearanceHelpers } from "./BufferMapClearanceHelpers";
import { BUFFER_ITEM_ID as ITEM } from "./getBufferTextSlots.constants";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  SingleLineTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../DistanceBufferEnvelope.schema";

/** Declares the fixed buffer headings and native inclusion ratio. */
export function getBufferHeadingSlots(
  input: Input,
  theme: ResolvedVideoTheme,
): TextSlot[] {
  const label = getGeospatialLabelSlot.bind(null, theme, ITEM);
  return [
    label(["copy", "context"], input.copy.context, 40, 30, 880, 16, 2),
    label(["labels", "qualifier"], input.labels.qualifier, 40, 78, 880, 14, 2),
    _mapHeader(
      label(["origin", "label"], input.origin.label, 40, 128, 370, 12, 2),
      input,
      theme,
    ),
    label(["copy", "source"], input.copy.source, 448, 128, 230, 12, 4),
    label(["copy", "result"], input.copy.result, 700, 128, 230, 12, 4),
    _mapHeader(
      label(["radiusUnits"], `r = ${input.radiusUnits}`, 40, 170, 290, 12, 1),
      input,
      theme,
    ),
    label(["labels", "unit"], input.labels.unit, 448, 200, 230, 12, 4),
    label(["labels", "inside"], input.labels.inside, 700, 200, 230, 12, 4),
    {
      ...label(
        ["labels", "outside"],
        input.labels.outside,
        60,
        580,
        860,
        12,
        1,
      ),
      ...BufferMapClearanceHelpers.getClearance(input, theme, true),
    },
    _ratioSlot(input, theme),
  ];
}

function _mapHeader(
  slot: TextSlot,
  input: Input,
  theme: ResolvedVideoTheme,
): TextSlot {
  return { ...slot, ...BufferMapClearanceHelpers.getClearance(input, theme) };
}

function _ratioSlot(
  input: Input,
  theme: ResolvedVideoTheme,
): SingleLineTextSlot {
  const clearance = BufferMapClearanceHelpers.getClearance(input, theme);
  return getGeospatialRawSlot(theme, {
    item: ITEM,
    slotId: "locations.ratio",
    fieldPath: ["locations"],
    text: `${getBufferIncludedLocations(input).length}/${input.locations.length}`,
    x: 400,
    y: 170,
    width: 376,
    anchor: "end",
    inheritedFamily: true,
    ...clearance,
    availableBounds: clearance.availableBounds,
  });
}
