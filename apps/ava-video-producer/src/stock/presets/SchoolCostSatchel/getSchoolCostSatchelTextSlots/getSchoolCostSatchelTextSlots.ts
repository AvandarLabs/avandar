import { prop } from "@avandar/utils";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { withStockTextClearance } from "../../../primitives/stockTextSlots";
import {
  getSatchelOrderedExpenses,
  getSatchelThemeMetrics,
  getSatchelTimelineFromTheme,
} from "../SchoolCostSatchelTextGeometry";
import { getSatchelClearanceRelations } from "./getSatchelClearanceRelations";
import {
  getSatchelExpenseSlots,
  type SatchelBuildContext,
} from "./getSatchelExpenseSlots";
import { getSatchelStaticSlots } from "./getSatchelStaticSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SchoolCostSatchel.schema";

type Options = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _clampSlotBounds(slot: TextSlot): TextSlot {
  if (!slot.availableBounds) {
    return slot;
  }
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(
      slot.availableBounds,
      slot.availableBounds,
    ),
  };
}

/** Declares every checked text slot for `school-cost-satchel`. */
export function getSchoolCostSatchelTextSlots({
  input,
  theme,
}: Readonly<Options>): TextSlot[] {
  const ordered = getSatchelOrderedExpenses(input, theme);
  const total = input.expenses.reduce((sum, expense) => {
    return sum + expense.amount;
  }, 0);
  const context: SatchelBuildContext = {
    input,
    theme,
    ordered,
    timeline: getSatchelTimelineFromTheme(input, theme),
    metrics: getSatchelThemeMetrics(theme),
    total,
  };
  const { upperSlots, lowerSlots } = getSatchelStaticSlots(context);
  const rawSlots: TextSlot[] = [
    ...upperSlots,
    ...getSatchelExpenseSlots(context),
    ...lowerSlots,
  ];
  const mountedIds = new Set(rawSlots.map(prop("slotId")));
  const cleared = withStockTextClearance(
    rawSlots,
    getSatchelClearanceRelations(ordered, mountedIds),
  );
  return cleared.map(_clampSlotBounds);
}
