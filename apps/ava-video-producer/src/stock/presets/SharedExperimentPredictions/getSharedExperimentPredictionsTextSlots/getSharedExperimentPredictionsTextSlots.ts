import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { withStockTextClearance } from "../../../primitives/stockTextSlots";
import { getSharedExperimentTimelineFromTheme } from "../SharedExperimentPredictionsTextGeometry";
import { getSharedExperimentClearanceRelations } from "./getSharedExperimentClearanceRelations";
import {
  getSharedExperimentFlagSlots,
  type SharedExperimentBuildContext,
} from "./getSharedExperimentFlagSlots";
import { getSharedExperimentLaneSlots } from "./getSharedExperimentLaneSlots";
import { getSharedExperimentStaticSlots } from "./getSharedExperimentStaticSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SharedExperimentPredictions.schema";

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
 * Declares heading, track, observation, participant lane, flag, and caption
 * slots for `shared-experiment-predictions` across all poses and obstacles.
 */
export function getSharedExperimentPredictionsTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context: SharedExperimentBuildContext = {
    input,
    theme,
    timeline: getSharedExperimentTimelineFromTheme(input, theme),
  };
  const slots: TextSlot[] = [
    ...getSharedExperimentStaticSlots(context),
    ...getSharedExperimentLaneSlots(context),
    ...getSharedExperimentFlagSlots(context),
  ];
  return withStockTextClearance(
    slots,
    getSharedExperimentClearanceRelations(input),
  ).map(_clampClearedSlot);
}
