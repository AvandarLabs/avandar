import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { withStockTextClearance } from "../../../primitives/stockTextSlots";
import {
  getSchoolLunchThemeMetrics,
  getSchoolLunchTimelineFromTheme,
} from "../SchoolLunchTrayCompositionTextGeometry";
import { getSchoolLunchClearanceRelations } from "./getSchoolLunchClearanceRelations";
import {
  getSchoolLunchCompartmentSlots,
  type SchoolLunchBuildContext,
} from "./getSchoolLunchCompartmentSlots";
import { getSchoolLunchStaticSlots } from "./getSchoolLunchStaticSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SchoolLunchTrayComposition.schema";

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
 * Declares plan, legend, learner, tray compartment, tally, and caption slots
 * for `school-lunch-tray-composition` across every frame pose and obstacle.
 */
export function getSchoolLunchTrayCompositionTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context: SchoolLunchBuildContext = {
    input,
    theme,
    timeline: getSchoolLunchTimelineFromTheme(input, theme),
    metrics: getSchoolLunchThemeMetrics(theme),
  };
  const { planSlot, legendSlots, learnerSlots, tallySlots, captionSlot } =
    getSchoolLunchStaticSlots(context);
  const slots: TextSlot[] = [
    planSlot,
    ...legendSlots,
    ...learnerSlots,
    ...getSchoolLunchCompartmentSlots(context),
    ...tallySlots,
    captionSlot,
  ];
  return withStockTextClearance(
    slots,
    getSchoolLunchClearanceRelations(input),
  ).map(_clampClearedSlot);
}
