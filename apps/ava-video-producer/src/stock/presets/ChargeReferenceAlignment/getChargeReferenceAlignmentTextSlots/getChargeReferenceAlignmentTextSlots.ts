import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { withStockTextClearance } from "../../../primitives/stockTextSlots";
import {
  getChargeThemeMetrics,
  getChargeTimelineFromTheme,
} from "../ChargeReferenceAlignmentTextGeometry";
import { getChargeClearanceRelations } from "./getChargeClearanceRelations";
import {
  getChargeContextSlots,
  type ChargeBuildContext,
} from "./getChargeContextSlots";
import { getChargeRulerAndCaptionSlots } from "./getChargeRulerSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ChargeReferenceAlignment.schema";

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
 * Declares all caption, context, literal-data, ruler, and difference slots for
 * `charge-reference-alignment`.
 */
export function getChargeReferenceAlignmentTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context: ChargeBuildContext = {
    input,
    theme,
    timeline: getChargeTimelineFromTheme(input, theme),
    metrics: getChargeThemeMetrics(theme),
  };
  const slots: TextSlot[] = [
    ...getChargeRulerAndCaptionSlots(context),
    ...getChargeContextSlots(context),
  ];
  return withStockTextClearance(slots, getChargeClearanceRelations(input)).map(
    _clampClearedSlot,
  );
}
