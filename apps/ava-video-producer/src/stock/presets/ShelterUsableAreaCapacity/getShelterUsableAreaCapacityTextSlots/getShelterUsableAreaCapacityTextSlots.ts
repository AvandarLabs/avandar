import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { withStockTextClearance } from "../../../primitives/stockTextSlots";
import {
  getShelterThemeMetrics,
  getShelterTimelineFromTheme,
} from "../ShelterUsableAreaCapacityTextGeometry";
import { getShelterClearanceRelations } from "./getShelterClearanceRelations";
import { getShelterHeaderAndLegendSlots } from "./getShelterHeaderAndLegendSlots";
import { getShelterPoseObstacles } from "./getShelterObstacleHelpers";
import { getShelterRevealedSlots } from "./getShelterRevealedSlots";
import { getShelterTileSlots } from "./getShelterTileSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ShelterUsableAreaCapacity.schema";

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
 * Declares context, accounting, legend, revealed measures/summary, and moving
 * excluded-tile role-number slots for `shelter-usable-area-capacity`.
 */
export function getShelterUsableAreaCapacityTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const timeline = getShelterTimelineFromTheme(input, theme);
  const metrics = getShelterThemeMetrics(theme);
  const allObstacles = timeline.flatMap((pose) => {
    return getShelterPoseObstacles(input, pose, metrics);
  });
  const revealedObstacles = timeline
    .filter((pose) => {
      return pose.reveal > 0;
    })
    .flatMap((pose) => {
      return getShelterPoseObstacles(input, pose, metrics);
    });
  const slots = [
    ...getShelterHeaderAndLegendSlots({
      input,
      theme,
      obstacles: allObstacles,
    }),
    ...getShelterRevealedSlots({ input, theme, obstacles: revealedObstacles }),
    ...getShelterTileSlots({ input, theme, timeline }),
  ];
  return withStockTextClearance(slots, getShelterClearanceRelations()).map(
    _clampClearedSlot,
  );
}
