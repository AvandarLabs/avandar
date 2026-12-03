import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { withStockTextClearance } from "../../../primitives/stockTextSlots";
import {
  getDisclosureCopySchedule,
  getDisclosureThemeMetrics,
  getDisclosureTimelineFromTheme,
} from "../DisclosureApertureTextGeometry";
import { getDisclosureClearanceRelations } from "./getDisclosureClearanceRelations";
import {
  getDisclosureBaseCaptionSlots,
  getDisclosureCopySlots,
  type DisclosureBuildContext,
} from "./getDisclosureCopySlots";
import { getDisclosureFieldSlots } from "./getDisclosureFieldSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../DisclosureAperture.schema";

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
 * Declares legend captions, original source field rows, and mounted outbound
 * copy rows for `disclosure-aperture`, or `[]` when `showLabels` is `false`.
 */
export function getDisclosureApertureTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  if (!input.showLabels) {
    return [];
  }
  const schedule = getDisclosureCopySchedule(input, theme);
  const baseCaptions = getDisclosureBaseCaptionSlots(input, theme);
  const context: DisclosureBuildContext = {
    input,
    theme,
    schedule,
    timeline: getDisclosureTimelineFromTheme(input, theme, schedule),
    metrics: getDisclosureThemeMetrics(theme),
    captionLineBoxes: baseCaptions.flatMap(getStockSlotLineBounds),
  };
  const slots = [
    ...getDisclosureCopySlots(context, baseCaptions),
    ...getDisclosureFieldSlots(context),
  ];
  return withStockTextClearance(
    slots,
    getDisclosureClearanceRelations(input, schedule),
  ).map(_clampClearedSlot);
}
