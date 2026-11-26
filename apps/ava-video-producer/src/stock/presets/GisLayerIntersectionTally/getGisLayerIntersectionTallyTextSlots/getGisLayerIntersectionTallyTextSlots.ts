import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { withStockTextClearance } from "../../../primitives/stockTextSlots";
import {
  getGisThemeMetrics,
  getGisTimelineFromTheme,
} from "../GisLayerIntersectionTallyTextGeometry";
import { getGisCaptionAndTallySlots } from "./getGisCaptionAndTallySlots";
import { getGisClearanceRelations } from "./getGisClearanceRelations";
import {
  getGisHouseholdSlots,
  type GisBuildContext,
} from "./getGisHouseholdSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../GisLayerIntersectionTally.schema";

function _clampClearedSlot(slot: TextSlot): TextSlot {
  return slot.availableBounds
    ? {
        ...slot,
        availableBounds: getIntersectedStockBounds(
          slot.availableBounds,
          slot.availableBounds,
        ),
      }
    : slot;
}

/**
 * Declares all caption, layer, household badge, household caption, and tally
 * slots for `gis-layer-intersection-tally`.
 */
export function getGisLayerIntersectionTallyTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context: GisBuildContext = {
    input,
    theme,
    timeline: getGisTimelineFromTheme(input, theme),
    metrics: getGisThemeMetrics(theme),
  };
  const slots: TextSlot[] = [
    ...getGisCaptionAndTallySlots(context),
    ...getGisHouseholdSlots(context),
  ];
  return withStockTextClearance(slots, getGisClearanceRelations(input)).map(
    _clampClearedSlot,
  );
}
