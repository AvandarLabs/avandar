import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import { getFundingLabelsLayout } from "../FundingLabels/getFundingLabelsLayout";
import {
  ALLOCATION_ITEM,
  createAllocationNeighbor,
  getAllocationSlotDiagnostic,
  getAllocationThemeMetrics,
} from "../PooledDonorAllocationTextGeometry";
import { getAllocationClearanceRelations } from "./getAllocationClearanceRelations";
import {
  ALLOCATION_CANVAS_EDGES,
  getAllocationEnvelopeAndPoolSlots,
  type AllocationBuildContext,
} from "./getAllocationEnvelopeAndPoolSlots";
import { getAllocationObstacleBoxes } from "./getAllocationObstacleBoxes";
import {
  getClippedAllocationSegmentBoxes,
  type AllocationPoseObstacles,
} from "./getAllocationSegmentObstacles";
import { getAllocationTimelineFromTheme } from "./getAllocationTimelineFromTheme";
import { getAllocationTokenSlots } from "./getAllocationTokenSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PooledDonorAllocation.schema";

const POOL_ADJACENT_IDS = new Set(["labels.pool", "labels.remaining"]);

function _clearLabelSlot(
  context: Readonly<AllocationBuildContext>,
  baseSlot: WrappedTextSlot,
): WrappedTextSlot {
  const { theme } = context;
  const bands = getStockSlotLineBounds(baseSlot);
  const obstacles =
    bands.length === 0
      ? []
      : context.getDefaultPoseObstacles().flatMap((collected) => {
          return [
            ...collected.boxes,
            ...getClippedAllocationSegmentBoxes(collected.segments, bands),
          ];
        });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands,
      initial: ALLOCATION_CANVAS_EDGES,
      obstacles,
    }),
    ...getAllocationSlotDiagnostic({
      theme,
      boxNeighbor: POOL_ADJACENT_IDS.has(baseSlot.slotId)
        ? createAllocationNeighbor("funding.pool", "sketch.box")
        : undefined,
      shapeNeighbor: createAllocationNeighbor(
        "allocation.shapes",
        "sketch.shape",
      ),
      motionNeighbor: createAllocationNeighbor(
        "allocation.motion",
        "motion.travel.easing",
      ),
    }),
  };
}

function _getFundingAndDonorLabelSlots(
  context: Readonly<AllocationBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const layout = getFundingLabelsLayout({ input });
  const captionSlots = layout.slots.map((entry) => {
    return _clearLabelSlot(
      context,
      getStockLabelSlot(
        theme,
        ALLOCATION_ITEM,
        entry.fieldPath,
        entry.text,
        entry.x,
        entry.y,
        entry.width,
        entry.fontSize,
        entry.maxLines,
      ),
    );
  });
  const donorWidth = 880 / input.contributions.length;
  const donorSlots = input.contributions.map((donor, index) => {
    return _clearLabelSlot(
      context,
      getStockLabelSlot(
        theme,
        ALLOCATION_ITEM,
        ["contributions", index, "donorLabel"],
        donor.donorLabel,
        40 + index * donorWidth,
        83,
        donorWidth - 22,
        12,
        3,
      ),
    );
  });
  return [...captionSlots, ...donorSlots];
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
 * Declares all caption, donor, pool, envelope, and token text slots for
 * `pooled-donor-allocation`.
 */
export function getPooledDonorAllocationTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const timeline = getAllocationTimelineFromTheme(input, theme);
  const metrics = getAllocationThemeMetrics(theme);
  let cachedDefaultObstacles: AllocationPoseObstacles[] | undefined;
  const context: AllocationBuildContext = {
    input,
    theme,
    timeline,
    metrics,
    getDefaultPoseObstacles: () => {
      cachedDefaultObstacles ??= timeline.map((pose) => {
        return getAllocationObstacleBoxes({ input, pose, metrics });
      });
      return cachedDefaultObstacles;
    },
  };
  const slots: TextSlot[] = [
    ..._getFundingAndDonorLabelSlots(context),
    ...getAllocationEnvelopeAndPoolSlots(context),
    ...getAllocationTokenSlots(context),
  ];
  return withStockTextClearance(
    slots,
    getAllocationClearanceRelations(input),
  ).map(_clampClearedSlot);
}
