import {
  getBoundsClearedOfObstacles,
  type StockBoundsEdges,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  WORK_DECOMPOSITION_ITEM,
  createWorkNeighbor,
  getWorkSlotDiagnostic,
  type WorkFramePose,
  type WorkThemeMetrics,
} from "../WorkDecompositionTextGeometry";
import { getWorkObstaclesForPose } from "./getWorkObstaclesForPose";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { getWorkPartitionFromInput } from "../getWorkPartitionFromInput";
import type { Input } from "../WorkDecomposition.schema";

type PartitionPiece = ReturnType<typeof getWorkPartitionFromInput>[number];

/** Shared build context for Work Decomposition slot producers. */
export type WorkBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  pieces: readonly PartitionPiece[];
  timeline: readonly WorkFramePose[];
  metrics: Readonly<WorkThemeMetrics>;
};

function _getParentMotionEdges(
  timeline: readonly WorkFramePose[],
): StockBoundsEdges {
  const box = timeline
    .filter((pose) => {
      return pose.introVisible;
    })
    .reduce<StockTextRectangle>((current, pose) => {
      return getIntersectedStockBounds(current, {
        x: STOCK_TEXT_CANVAS.x,
        y: STOCK_TEXT_CANVAS.y - (pose.parentY - 120),
        width: STOCK_TEXT_CANVAS.width,
        height: STOCK_TEXT_CANVAS.height,
      });
    }, STOCK_TEXT_CANVAS);
  return {
    left: box.x,
    top: box.y,
    right: box.x + box.width,
    bottom: box.y + box.height,
  };
}

/** Declares the animated `parentLabel` slot across slab and separated poses. */
export function getWorkParentSlot(
  context: Readonly<WorkBuildContext>,
): WrappedTextSlot {
  const { input, theme, pieces, timeline, metrics } = context;
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      WORK_DECOMPOSITION_ITEM,
      ["parentLabel"],
      input.parentLabel,
      340,
      120,
      540,
      20,
      2,
    ),
    anchor: "middle",
  };
  const bands = getStockSlotLineBounds(baseSlot);
  const obstacles = timeline
    .filter((pose) => {
      return pose.introVisible && pose.separation >= 1;
    })
    .flatMap((pose) => {
      return getWorkObstaclesForPose(pieces, pose, metrics, bands);
    });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands,
      initial: _getParentMotionEdges(timeline),
      obstacles,
    }),
    ...getWorkSlotDiagnostic({
      theme,
      boxNeighbor: createWorkNeighbor("work.slab", "sketch.box"),
      shapeNeighbor: createWorkNeighbor("work.brackets", "sketch.shape"),
      motionNeighbor: createWorkNeighbor(
        "work.separation",
        "motion.reveal.easing",
      ),
    }),
  };
}
