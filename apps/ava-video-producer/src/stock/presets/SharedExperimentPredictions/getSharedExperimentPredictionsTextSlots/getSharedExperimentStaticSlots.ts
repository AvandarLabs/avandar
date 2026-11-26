import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  SHARED_EXPERIMENT_ITEM,
  type SharedExperimentFramePose,
} from "../SharedExperimentPredictionsTextGeometry";
import { finalizeSharedExperimentStaticSlot } from "./finalizeSharedExperimentStaticSlot";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { SharedExperimentBuildContext } from "./getSharedExperimentFlagSlots";

type HeaderSlotSpec = {
  slot: WrappedTextSlot;
  isVisible: (pose: Readonly<SharedExperimentFramePose>) => boolean;
  box: boolean;
  shape: boolean;
};

function _alwaysVisible(): boolean {
  return true;
}

function _isObservationVisible(
  pose: Readonly<SharedExperimentFramePose>,
): boolean {
  return pose.observationVisible;
}

function _buildTopSpecs(
  context: Readonly<SharedExperimentBuildContext>,
): HeaderSlotSpec[] {
  const { input, theme } = context;
  const experiment = getStockLabelSlot(
    theme,
    SHARED_EXPERIMENT_ITEM,
    ["labels", "experiment"],
    input.labels.experiment,
    40,
    35,
    880,
    20,
    1,
  );
  const prediction = getStockLabelSlot(
    theme,
    SHARED_EXPERIMENT_ITEM,
    ["labels", "prediction"],
    input.labels.prediction,
    40,
    86,
    880,
    16,
    2,
  );
  return [
    { slot: experiment, isVisible: _alwaysVisible, box: true, shape: false },
    { slot: prediction, isVisible: _alwaysVisible, box: true, shape: false },
  ];
}

function _buildObservationSpecs(
  context: Readonly<SharedExperimentBuildContext>,
): HeaderSlotSpec[] {
  const { input, theme } = context;
  const observation = getStockLabelSlot(
    theme,
    SHARED_EXPERIMENT_ITEM,
    ["labels", "observation"],
    input.labels.observation,
    40,
    506,
    340,
    14,
    3,
  );
  const observationValue: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SHARED_EXPERIMENT_ITEM,
      ["observationDistance"],
      `${input.observationDistance} ${input.track.unit}`,
      40,
      553,
      340,
      12,
      2,
    ),
    slotId: "observation.value",
  };
  return [
    {
      slot: observation,
      isVisible: _isObservationVisible,
      box: true,
      shape: input.showDistanceDifferences,
    },
    {
      slot: observationValue,
      isVisible: _isObservationVisible,
      box: true,
      shape: input.showDistanceDifferences,
    },
  ];
}

function _buildTrackSpecs(
  context: Readonly<SharedExperimentBuildContext>,
): HeaderSlotSpec[] {
  const { input, theme } = context;
  const origin = getStockLabelSlot(
    theme,
    SHARED_EXPERIMENT_ITEM,
    ["labels", "origin"],
    input.labels.origin,
    405,
    532,
    250,
    14,
    3,
  );
  const trackRange: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SHARED_EXPERIMENT_ITEM,
      ["track", "maximum"],
      `0 / ${input.track.maximum} ${input.track.unit}`,
      680,
      546,
      240,
      12,
      2,
    ),
    slotId: "track.range",
  };
  return [
    { slot: origin, isVisible: _alwaysVisible, box: true, shape: false },
    { slot: trackRange, isVisible: _alwaysVisible, box: true, shape: false },
  ];
}

function _buildCaptionSpec(
  context: Readonly<SharedExperimentBuildContext>,
): HeaderSlotSpec {
  return {
    slot: getStockLabelSlot(
      context.theme,
      SHARED_EXPERIMENT_ITEM,
      ["caption"],
      context.input.caption,
      40,
      589,
      880,
      12,
      1,
    ),
    isVisible: _alwaysVisible,
    box: true,
    shape: false,
  };
}

/** Declares all static heading, observation, track, and caption slots. */
export function getSharedExperimentStaticSlots(
  context: Readonly<SharedExperimentBuildContext>,
): WrappedTextSlot[] {
  return [
    ..._buildTopSpecs(context),
    ..._buildObservationSpecs(context),
    ..._buildTrackSpecs(context),
    _buildCaptionSpec(context),
  ].map(({ slot, isVisible, box, shape }) => {
    return finalizeSharedExperimentStaticSlot({
      context,
      baseSlot: slot,
      isVisible,
      includeBoxNeighbor: box,
      includeShapeNeighbor: shape,
    });
  });
}
