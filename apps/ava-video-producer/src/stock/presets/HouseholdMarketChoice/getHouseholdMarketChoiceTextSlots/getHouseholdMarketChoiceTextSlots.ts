import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { withStockTextClearance } from "../../../primitives/stockTextSlots";
import {
  getMarketThemeMetrics,
  getMarketTimelineFromTheme,
} from "../HouseholdMarketChoiceTextGeometry";
import { getMarketClearanceRelations } from "./getMarketClearanceRelations";
import {
  getMarketRawTextSlots,
  type MarketBuildContext,
} from "./getMarketRawTextSlots";
import { getMarketWrappedTextSlots } from "./getMarketWrappedTextSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../HouseholdMarketChoice.schema";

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
 * Declares all wrapped labels and raw numeric price, balance, total, and
 * tender slots for `household-market-choice` across all 180 frames.
 */
export function getHouseholdMarketChoiceTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context: MarketBuildContext = {
    input,
    theme,
    timeline: getMarketTimelineFromTheme(input, theme),
    metrics: getMarketThemeMetrics(theme),
  };
  const slots: TextSlot[] = [
    ...getMarketWrappedTextSlots(context),
    ...getMarketRawTextSlots(context),
  ];
  return withStockTextClearance(slots, getMarketClearanceRelations(input)).map(
    _clampClearedSlot,
  );
}
