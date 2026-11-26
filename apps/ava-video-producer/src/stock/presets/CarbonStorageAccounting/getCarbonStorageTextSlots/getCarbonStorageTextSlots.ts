import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  CARBON_STORAGE_ITEM,
  getCarbonThemeMetrics,
  getCarbonTimelineFromTheme,
} from "../CarbonStorageAccountingTextGeometry";
import { clearCarbonExposedCanvasSlots } from "./clearCarbonExposedCanvasSlots";
import { getCarbonAccountingSlots } from "./getCarbonAccountingSlots";
import { getCarbonClearanceRelations } from "./getCarbonClearanceRelations";
import {
  getCarbonPhysicalSlots,
  type CarbonBuildContext,
} from "./getCarbonPhysicalSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../CarbonStorageAccounting.schema";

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

function _getBoundaryBannerSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  return [
    getStockLabelSlot(
      theme,
      CARBON_STORAGE_ITEM,
      ["boundary", "label"],
      input.boundary.label,
      50,
      46,
      860,
      14,
      2,
    ),
    getStockLabelSlot(
      theme,
      CARBON_STORAGE_ITEM,
      ["boundary", "periodLabel"],
      input.boundary.periodLabel,
      50,
      78,
      860,
      14,
      2,
    ),
    getStockLabelSlot(
      theme,
      CARBON_STORAGE_ITEM,
      ["boundary", "includedActivities"],
      input.boundary.includedActivities,
      50,
      110,
      860,
      14,
      2,
    ),
  ];
}

function _getDecisionAndDisclaimerSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot[] {
  return [
    getStockLabelSlot(
      theme,
      CARBON_STORAGE_ITEM,
      ["decision", "actorLabel"],
      input.decision.actorLabel,
      50,
      152,
      450,
      12,
      2,
    ),
    getStockLabelSlot(
      theme,
      CARBON_STORAGE_ITEM,
      ["decision", "actionLabel"],
      input.decision.actionLabel,
      50,
      188,
      450,
      12,
      2,
    ),
    getStockLabelSlot(
      theme,
      CARBON_STORAGE_ITEM,
      ["copy", "disclaimer"],
      input.copy.disclaimer,
      50,
      585,
      870,
      12,
      1,
    ),
  ];
}

/**
 * Declares boundary, decision, physical mass, operating emission, and
 * conditional net accounting slots for `carbon-storage-accounting`.
 */
export function getCarbonStorageTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context: CarbonBuildContext = {
    input,
    theme,
    timeline: getCarbonTimelineFromTheme(input, theme),
    metrics: getCarbonThemeMetrics(input, theme),
  };
  const slots: TextSlot[] = [
    ..._getBoundaryBannerSlots(input, theme),
    ..._getDecisionAndDisclaimerSlots(input, theme),
    ...getCarbonPhysicalSlots(context),
    ...getCarbonAccountingSlots(context),
  ];
  const cleared = withStockTextClearance(
    slots,
    getCarbonClearanceRelations(input),
  );
  return clearCarbonExposedCanvasSlots(context, cleared).map(_clampClearedSlot);
}
