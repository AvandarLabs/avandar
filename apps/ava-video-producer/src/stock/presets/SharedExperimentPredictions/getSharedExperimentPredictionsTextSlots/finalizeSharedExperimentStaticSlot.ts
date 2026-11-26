import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  createSharedExperimentNeighbor,
  getSharedExperimentSlotDiagnostic,
  type SharedExperimentFramePose,
} from "../SharedExperimentPredictionsTextGeometry";
import { getSharedExperimentStaticObstaclesForPose } from "./getSharedExperimentObstacleBoxes";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { SharedExperimentBuildContext } from "./getSharedExperimentFlagSlots";

type SharedExperimentStaticSlotOptions = {
  context: Readonly<SharedExperimentBuildContext>;
  baseSlot: WrappedTextSlot;
  isVisible: (pose: Readonly<SharedExperimentFramePose>) => boolean;
  includeBoxNeighbor: boolean;
  includeShapeNeighbor: boolean;
};

/** Finalizes bounds and diagnostics for one static Shared Experiment slot. */
export function finalizeSharedExperimentStaticSlot({
  context,
  baseSlot,
  isVisible,
  includeBoxNeighbor,
  includeShapeNeighbor,
}: Readonly<SharedExperimentStaticSlotOptions>): WrappedTextSlot {
  const { input, theme, timeline } = context;
  const obstacles = timeline.filter(isVisible).flatMap((pose) => {
    return getSharedExperimentStaticObstaclesForPose(input, pose);
  });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.height,
      },
      obstacles,
    }),
    ...getSharedExperimentSlotDiagnostic({
      theme,
      boxNeighbor: includeBoxNeighbor
        ? createSharedExperimentNeighbor("track.panel", "sketch.box")
        : undefined,
      shapeNeighbor: includeShapeNeighbor
        ? createSharedExperimentNeighbor("difference.arrow", "sketch.shape")
        : undefined,
    }),
  };
}
