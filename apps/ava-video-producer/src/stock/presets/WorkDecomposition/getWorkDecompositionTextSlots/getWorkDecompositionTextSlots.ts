import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import { getWorkPartitionFromInput } from "../getWorkPartitionFromInput";
import {
  WORK_DECOMPOSITION_ITEM,
  createWorkNeighbor,
  getWorkSlotDiagnostic,
  getWorkThemeMetrics,
  getWorkTimelineFromTheme,
} from "../WorkDecompositionTextGeometry";
import { getWorkClearanceRelations } from "./getWorkClearanceRelations";
import { getWorkObstaclesForPose } from "./getWorkObstaclesForPose";
import { getWorkParentSlot, type WorkBuildContext } from "./getWorkParentSlot";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../WorkDecomposition.schema";

type WorkFinalizeOptions = {
  baseSlot: WrappedTextSlot;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
};

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _finalizeSeparatedSlot(
  context: Readonly<WorkBuildContext>,
  options: Readonly<WorkFinalizeOptions>,
): WrappedTextSlot {
  const { theme, pieces, timeline, metrics } = context;
  const { baseSlot, boxNeighbor, shapeNeighbor } = options;
  const bands = getStockSlotLineBounds(baseSlot);
  const obstacles = timeline
    .filter((pose) => {
      return pose.introVisible && pose.separation > 0;
    })
    .flatMap((pose) => {
      return getWorkObstaclesForPose(pieces, pose, metrics, bands);
    });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands,
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...getWorkSlotDiagnostic({
      theme,
      boxNeighbor,
      shapeNeighbor,
      motionNeighbor: createWorkNeighbor(
        "work.separation",
        "motion.reveal.easing",
      ),
    }),
  };
}

function _buildEffortSlot(
  context: Readonly<WorkBuildContext>,
  effort: number,
  index: number,
  labelY: number,
): WrappedTextSlot {
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      context.theme,
      WORK_DECOMPOSITION_ITEM,
      ["workItems", index, "effort"],
      String(effort),
      640,
      labelY + 17,
      26,
      12,
      1,
    ),
    anchor: "end",
    breakLongWords: false,
  };
  return _finalizeSeparatedSlot(context, {
    baseSlot,
    boxNeighbor: createWorkNeighbor("work.slab", "sketch.box"),
    shapeNeighbor: createWorkNeighbor("work.leaders", "sketch.shape"),
  });
}

function _getPieceSlots(
  context: Readonly<WorkBuildContext>,
): WrappedTextSlot[] {
  const leaderNeighbor = createWorkNeighbor("work.leaders", "sketch.shape");
  return context.pieces.flatMap((piece, index) => {
    const labelY = 222 + index * 56;
    const labelSlot = _finalizeSeparatedSlot(context, {
      baseSlot: getStockLabelSlot(
        context.theme,
        WORK_DECOMPOSITION_ITEM,
        ["workItems", index, "label"],
        piece.label,
        660,
        labelY,
        264,
        14,
        2,
      ),
      shapeNeighbor: leaderNeighbor,
    });
    return context.input.showEffortValues
      ? [labelSlot, _buildEffortSlot(context, piece.effort, index, labelY)]
      : [labelSlot];
  });
}

function _getTotalEffortSlots(
  context: Readonly<WorkBuildContext>,
): WrappedTextSlot[] {
  if (!context.input.showEffortValues) {
    return [];
  }
  const total = context.input.workItems.reduce((sum, item) => {
    return sum + item.effort;
  }, 0);
  return [
    _finalizeSeparatedSlot(context, {
      baseSlot: {
        ...getStockLabelSlot(
          context.theme,
          WORK_DECOMPOSITION_ITEM,
          ["workItems"],
          String(total),
          100,
          564,
          60,
          16,
          1,
        ),
        slotId: "totalEffort",
        breakLongWords: false,
      },
      boxNeighbor: createWorkNeighbor("work.slab", "sketch.box"),
      shapeNeighbor: createWorkNeighbor("work.brackets", "sketch.shape"),
    }),
  ];
}

function _getSummarySlots(
  context: Readonly<WorkBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const groupingSlot = _finalizeSeparatedSlot(context, {
    baseSlot: getStockLabelSlot(
      theme,
      WORK_DECOMPOSITION_ITEM,
      ["groupingLabel"],
      input.groupingLabel,
      660,
      146,
      264,
      16,
      3,
    ),
  });
  const unitSlot = _finalizeSeparatedSlot(context, {
    baseSlot: {
      ...getStockLabelSlot(
        theme,
        WORK_DECOMPOSITION_ITEM,
        ["unitLabel"],
        input.unitLabel,
        340,
        564,
        400,
        14,
        1,
      ),
      anchor: "middle",
    },
    boxNeighbor: createWorkNeighbor("work.slab", "sketch.box"),
    shapeNeighbor: createWorkNeighbor("work.brackets", "sketch.shape"),
  });
  return [groupingSlot, unitSlot, ..._getTotalEffortSlots(context)];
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
 * Declares parent, grouping, piece label, optional effort, and unit text slots
 * for `work-decomposition`.
 */
export function getWorkDecompositionTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context: WorkBuildContext = {
    input,
    theme,
    pieces: getWorkPartitionFromInput(input),
    timeline: getWorkTimelineFromTheme(theme),
    metrics: getWorkThemeMetrics(theme),
  };
  const slots = [
    getWorkParentSlot(context),
    ..._getPieceSlots(context),
    ..._getSummarySlots(context),
  ];
  return withStockTextClearance(slots, getWorkClearanceRelations(input)).map(
    _clampClearedSlot,
  );
}
