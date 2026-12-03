import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  DASHBOARD_ASSEMBLY_ITEM,
  getDashboardPaintOrderIndices,
  getDashboardThemeMetrics,
  getDashboardTimelineFromTheme,
} from "../DashboardSlotAssemblyTextGeometry";
import { getDashboardClearanceRelations } from "./getDashboardClearanceRelations";
import { getDashboardContextSlots } from "./getDashboardContextSlots";
import { getDashboardWidgetSlots } from "./getDashboardWidgetSlots";
import {
  getDashboardWidgetEntryGroups,
  type DashboardBuildContext,
} from "./getDashboardWidgetSpecs";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../DashboardSlotAssembly.schema";

function _getPaintOrderRanks(input: Readonly<Input>): number[] {
  const order = getDashboardPaintOrderIndices(input);
  return input.widgets.map((_widget, index) => {
    return order.indexOf(index);
  });
}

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
 * Declares board title, optional scope label, and every moving widget title
 * and body line slot for `dashboard-slot-assembly`.
 */
export function getDashboardSlotAssemblyTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const boardTitleSlot = getStockLabelSlot(
    theme,
    DASHBOARD_ASSEMBLY_ITEM,
    ["boardTitle"],
    input.boardTitle,
    24,
    40,
    912,
    18,
    2,
  );
  const context: DashboardBuildContext = {
    input,
    theme,
    timeline: getDashboardTimelineFromTheme(input, theme),
    metrics: getDashboardThemeMetrics(theme),
    paintOrderRanks: _getPaintOrderRanks(input),
    boardTitleSlot,
    boardTitleLines: getStockSlotLineBounds(boardTitleSlot),
  };
  const slots = [
    ...getDashboardContextSlots(context),
    ...getDashboardWidgetSlots(context, getDashboardWidgetEntryGroups(context)),
  ];
  return withStockTextClearance(
    slots,
    getDashboardClearanceRelations(input),
  ).map(_clampClearedSlot);
}
