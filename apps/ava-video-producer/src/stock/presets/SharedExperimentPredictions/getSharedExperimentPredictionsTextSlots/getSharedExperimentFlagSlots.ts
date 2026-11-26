import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  SHARED_EXPERIMENT_ITEM,
  SHARED_EXPERIMENT_UNIT_HALF_STROKE,
  createSharedExperimentNeighbor,
  getSharedExperimentLaneY,
  getSharedExperimentSlotDiagnostic,
  getSharedExperimentTargetX,
  type SharedExperimentFramePose,
} from "../SharedExperimentPredictionsTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SharedExperimentPredictions.schema";

/** Shared theme and timeline context for Shared Experiment text slots. */
export type SharedExperimentBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly SharedExperimentFramePose[];
};

function _getFlagContainer(
  targetX: number,
  laneY: number,
  index: number,
  timeline: readonly SharedExperimentFramePose[],
): StockTextRectangle {
  const innerPennant: StockTextRectangle = {
    x: targetX + SHARED_EXPERIMENT_UNIT_HALF_STROKE,
    y: laneY - 24 + SHARED_EXPERIMENT_UNIT_HALF_STROKE,
    width: 26 - SHARED_EXPERIMENT_UNIT_HALF_STROKE * 2,
    height: 21 - SHARED_EXPERIMENT_UNIT_HALF_STROKE * 2,
  };
  return timeline
    .filter((pose) => {
      return pose.flagVisible[index];
    })
    .reduce<StockTextRectangle>((current, pose) => {
      return getIntersectedStockBounds(current, {
        x: STOCK_TEXT_CANVAS.x - (pose.flagXs[index] - targetX),
        y: STOCK_TEXT_CANVAS.y,
        width: STOCK_TEXT_CANVAS.width,
        height: STOCK_TEXT_CANVAS.height,
      });
    }, innerPennant);
}

/** Declares moving participant flag pennant index slots across all poses. */
export function getSharedExperimentFlagSlots(
  context: Readonly<SharedExperimentBuildContext>,
): WrappedTextSlot[] {
  const { input, theme, timeline } = context;
  return input.learners.map((learner, index) => {
    const laneY = getSharedExperimentLaneY(index);
    const targetX = getSharedExperimentTargetX(
      learner.predictionDistance,
      input.track.maximum,
    );
    const baseSlot: WrappedTextSlot = {
      ...getStockLabelSlot(
        theme,
        SHARED_EXPERIMENT_ITEM,
        ["learners", index],
        String(index + 1),
        targetX + 13,
        laneY - 9,
        18,
        12,
        1,
      ),
      slotId: `learners.${index}.flag`,
      anchor: "middle",
      breakLongWords: false,
    };
    return {
      ...baseSlot,
      availableBounds: _getFlagContainer(targetX, laneY, index, timeline),
      ...getSharedExperimentSlotDiagnostic({
        theme,
        shapeNeighbor: createSharedExperimentNeighbor(
          `learners.${index}.flag.pennant`,
          "sketch.shape",
        ),
        includeTravelGuard: true,
        motionNeighbor: createSharedExperimentNeighbor(
          "flags.travel",
          "motion.travel.easing",
        ),
      }),
    };
  });
}
