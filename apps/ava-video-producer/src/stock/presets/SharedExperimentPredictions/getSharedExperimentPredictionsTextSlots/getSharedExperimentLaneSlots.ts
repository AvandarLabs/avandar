import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  SHARED_EXPERIMENT_ITEM,
  getSharedExperimentLaneY,
  type SharedExperimentFramePose,
} from "../SharedExperimentPredictionsTextGeometry";
import { finalizeSharedExperimentStaticSlot } from "./finalizeSharedExperimentStaticSlot";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { SharedExperimentBuildContext } from "./getSharedExperimentFlagSlots";

function _alwaysVisible(): boolean {
  return true;
}

function _isObservationVisible(
  pose: Readonly<SharedExperimentFramePose>,
): boolean {
  return pose.observationVisible;
}

function _getLearnerIdentitySlots(
  context: Readonly<SharedExperimentBuildContext>,
  index: number,
  laneY: number,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const learner = input.learners[index];
  const labelSlot = getStockLabelSlot(
    theme,
    SHARED_EXPERIMENT_ITEM,
    ["learners", index, "label"],
    learner.label,
    40,
    laneY - 15,
    150,
    14,
    3,
  );
  const indexSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SHARED_EXPERIMENT_ITEM,
      ["learners", index],
      String(index + 1),
      193,
      laneY - 15,
      16,
      12,
      1,
    ),
    slotId: `learners.${index}.index`,
    breakLongWords: false,
  };
  return [labelSlot, indexSlot].map((baseSlot) => {
    return finalizeSharedExperimentStaticSlot({
      context,
      baseSlot,
      isVisible: _alwaysVisible,
      includeBoxNeighbor: false,
      includeShapeNeighbor: input.showDistanceDifferences,
    });
  });
}

function _buildValueSlot(
  context: Readonly<SharedExperimentBuildContext>,
  index: number,
  laneY: number,
): WrappedTextSlot[] {
  const { input, theme } = context;
  if (!input.showPredictionValues) {
    return [];
  }
  const learner = input.learners[index];
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SHARED_EXPERIMENT_ITEM,
      ["learners", index, "predictionDistance"],
      `${learner.predictionDistance} ${input.track.unit}`,
      210,
      laneY - 12,
      196,
      12,
      2,
    ),
    slotId: `learners.${index}.value`,
  };
  return [
    finalizeSharedExperimentStaticSlot({
      context,
      baseSlot,
      isVisible: _alwaysVisible,
      includeBoxNeighbor: true,
      includeShapeNeighbor: input.showDistanceDifferences,
    }),
  ];
}

function _buildDifferenceSlot(
  context: Readonly<SharedExperimentBuildContext>,
  index: number,
  laneY: number,
): WrappedTextSlot[] {
  const { input, theme } = context;
  if (!input.showDistanceDifferences) {
    return [];
  }
  const learner = input.learners[index];
  const difference = Math.abs(
    learner.predictionDistance - input.observationDistance,
  );
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SHARED_EXPERIMENT_ITEM,
      ["learners", index, "predictionDistance"],
      `${difference} ${input.track.unit}`,
      210,
      laneY + 30,
      196,
      12,
      2,
    ),
    slotId: `learners.${index}.difference`,
  };
  return [
    finalizeSharedExperimentStaticSlot({
      context,
      baseSlot,
      isVisible: _isObservationVisible,
      includeBoxNeighbor: true,
      includeShapeNeighbor: true,
    }),
  ];
}

/** Declares participant name, index, prediction value, and difference slots. */
export function getSharedExperimentLaneSlots(
  context: Readonly<SharedExperimentBuildContext>,
): WrappedTextSlot[] {
  return context.input.learners.flatMap((_learner, index) => {
    const laneY = getSharedExperimentLaneY(index);
    return [
      ..._getLearnerIdentitySlots(context, index, laneY),
      ..._buildValueSlot(context, index, laneY),
      ..._buildDifferenceSlot(context, index, laneY),
    ];
  });
}
