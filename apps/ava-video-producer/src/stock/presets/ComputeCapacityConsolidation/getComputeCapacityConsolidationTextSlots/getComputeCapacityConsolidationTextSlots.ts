import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { withStockTextClearance } from "../../../primitives/stockTextSlots";
import {
  getComputeThemeMetrics,
  getComputeTimelineFromTheme,
} from "../ComputeCapacityConsolidationTextGeometry";
import { makeJobTransfersFromInput } from "../makeJobTransfersFromInput";
import { getComputeChromeSlots } from "./getComputeChromeSlots";
import { getComputeClearanceRelations } from "./getComputeClearanceRelations";
import { getComputeHostSlots } from "./getComputeHostSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ComputeCapacityConsolidation.schema";

type ComputeSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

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
 * Declares every painted text slot in `compute-capacity-consolidation` from
 * authored input and resolved theme tokens without React or motion hooks.
 */
export function getComputeCapacityConsolidationTextSlots({
  input,
  theme,
}: Readonly<ComputeSlotsOptions>): TextSlot[] {
  const metrics = getComputeThemeMetrics(input, theme);
  const plan = makeJobTransfersFromInput(input);
  const timeline = getComputeTimelineFromTheme(input, theme, plan);
  const context = {
    input,
    theme,
    metrics,
    timeline,
    hasMovingJobs: plan.transfers.length > 0,
  };
  const chromeSlots = getComputeChromeSlots(context);
  const hostSlots = getComputeHostSlots(context);
  const rawSlots = [...chromeSlots, ...hostSlots];
  const hasAction = timeline.some((pose) => {
    return pose.actionVisible;
  });
  const hasSummary = timeline.some((pose) => {
    return pose.summaryVisible;
  });
  const emptyIndices = timeline[0].bays.flatMap((bay, index) => {
    return bay.isEmpty && hasSummary ? [index] : [];
  });
  return withStockTextClearance(
    rawSlots,
    getComputeClearanceRelations(input, {
      hasAction,
      hasSummary,
      emptyIndices,
    }),
  ).map(_clampClearedSlot);
}
