import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { withStockTextClearance } from "../../../primitives/stockTextSlots";
import { getMissedVisitThemeMetrics } from "../MissedVisitReconnectTextGeometry";
import { getMissedVisitClearanceRelations } from "./getMissedVisitClearanceRelations";
import { getMissedVisitLedgerSlots } from "./getMissedVisitLedgerSlots";
import { getMissedVisitSettingAndCaseSlots } from "./getMissedVisitSettingAndCaseSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../MissedVisitReconnect.schema";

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
 * Declares every setting, case row, conditional outcome ledger, and bottom
 * total text slot for `missed-visit-reconnect`.
 */
export function getMissedVisitReconnectTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const metrics = getMissedVisitThemeMetrics(theme);
  const slots: TextSlot[] = [
    ...getMissedVisitSettingAndCaseSlots(input, theme, metrics),
    ...getMissedVisitLedgerSlots(input, theme),
  ];
  return withStockTextClearance(
    slots,
    getMissedVisitClearanceRelations(input),
  ).map(_clampClearedSlot);
}
