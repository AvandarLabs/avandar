import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { withStockTextClearance } from "../../../primitives/stockTextSlots";
import {
  getMobileClinicBookingObstacles,
  getMobileClinicMapObstacles,
  getMobileClinicSlotAndPersonObstacles,
  getMobileClinicThemeMetrics,
  getMobileClinicTimelineFromTheme,
} from "../MobileClinicRelocationTextGeometry";
import { getMobileClinicClearanceRelations } from "./getMobileClinicClearanceRelations";
import { getMobileClinicMapAndSlotTextSlots } from "./getMobileClinicMapAndSlotTextSlots";
import { getMobileClinicPeopleAndLedgerSlots } from "./getMobileClinicPeopleAndLedgerSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../MobileClinicRelocation.schema";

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
 * Declares every map, site, slot, person, and conditional ledger text slot for
 * `mobile-clinic-relocation`.
 */
export function getMobileClinicRelocationTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const metrics = getMobileClinicThemeMetrics(theme);
  const timeline = getMobileClinicTimelineFromTheme(input, theme);
  const mapObstacles = getMobileClinicMapObstacles(input, metrics, timeline);
  const bookingObstacles = getMobileClinicBookingObstacles(input);
  const { slotTabs, peopleGlyphs } = getMobileClinicSlotAndPersonObstacles(
    input,
    metrics.personStrokeHalf,
  );
  const slots: TextSlot[] = [
    ...getMobileClinicMapAndSlotTextSlots({
      input,
      theme,
      mapObstacles,
      bookingObstacles,
      slotTabs,
      peopleGlyphs,
    }),
    ...getMobileClinicPeopleAndLedgerSlots(input, theme, peopleGlyphs),
  ];
  return withStockTextClearance(
    slots,
    getMobileClinicClearanceRelations(input),
  ).map(_clampClearedSlot);
}
