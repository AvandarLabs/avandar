import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { withStockTextClearance } from "../../../primitives/stockTextSlots";
import {
  getClassroomThemeMetrics,
  getClassroomTimelineFromTheme,
} from "../ClassroomAccessRearrangementTextGeometry";
import { getClassroomClearanceRelations } from "./getClassroomClearanceRelations";
import {
  getClassroomLearnerKeySlots,
  type ClassroomBuildContext,
} from "./getClassroomLearnerKeySlots";
import { getClassroomStaticSlots } from "./getClassroomStaticSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ClassroomAccessRearrangement.schema";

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
 * Declares heading, phase, board, adaptation, roster, learner key, and
 * caption slots for `classroom-access-rearrangement` across all poses.
 */
export function getClassroomAccessRearrangementTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context: ClassroomBuildContext = {
    input,
    theme,
    timeline: getClassroomTimelineFromTheme(input, theme),
    metrics: getClassroomThemeMetrics(theme),
  };
  const slots: TextSlot[] = [
    ...getClassroomStaticSlots(context),
    ...getClassroomLearnerKeySlots(context),
  ];
  return withStockTextClearance(
    slots,
    getClassroomClearanceRelations(input),
  ).map(_clampClearedSlot);
}
