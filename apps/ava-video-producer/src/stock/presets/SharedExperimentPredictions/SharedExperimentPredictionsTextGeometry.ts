import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./SharedExperimentPredictions.schema";

/** Stock preset identity for Shared Experiment Predictions text slots. */
export const SHARED_EXPERIMENT_ITEM = "shared-experiment-predictions";

/** Half of the literal 1 px SVG stroke used on the track panel and flags. */
export const SHARED_EXPERIMENT_UNIT_HALF_STROKE = 0.5;

/** Frame visibility, flag positions, and ball coordinates across the loop. */
export type SharedExperimentFramePose = {
  frame: number;
  observationVisible: boolean;
  dropsVisible: boolean;
  flagVisible: readonly boolean[];
  flagXs: readonly number[];
  ballX: number;
  ballY: number;
};

type SharedExperimentDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  includeTravelGuard?: boolean;
  motionNeighbor?: TextSlotIdentity;
};

type SharedExperimentSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _mix(progress: number, fromValue: number, toValue: number): number {
  return fromValue + (toValue - fromValue) * progress;
}

function _getTravelProgress(
  theme: ResolvedVideoTheme,
  frame: number,
  startFrame: number,
  authoredFrames: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame,
    authoredFrames,
  });
}

/** Returns the lane centerline y-coordinate for participant `index`. */
export function getSharedExperimentLaneY(index: number): number {
  return 180 + index * 84;
}

/** Maps a track distance onto the authored horizontal track interval. */
export function getSharedExperimentTargetX(
  distance: number,
  maximum: number,
): number {
  return 450 + (430 * distance) / maximum;
}

/** Creates a non-text neighbor identity for Shared Experiment diagnostics. */
export function createSharedExperimentNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: SHARED_EXPERIMENT_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-profile or uncertified travel easing diagnostics. */
export function getSharedExperimentSlotDiagnostic(
  options: Readonly<SharedExperimentDiagnosticOptions>,
): SharedExperimentSlotDiagnostic | undefined {
  const {
    theme,
    boxNeighbor,
    shapeNeighbor,
    includeTravelGuard = false,
    motionNeighbor,
  } = options;
  if (boxNeighbor && theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [boxNeighbor],
    };
  }
  if (shapeNeighbor && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  if (!includeTravelGuard || !motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel"],
    neighbors: [motionNeighbor],
  });
}

function _buildPoseAtFrame(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
  staggerStep: number,
): SharedExperimentFramePose {
  const descent = _getTravelProgress(theme, frame, 76, 10);
  const roll = _getTravelProgress(theme, frame, 86, 22);
  const observedX = getSharedExperimentTargetX(
    input.observationDistance,
    input.track.maximum,
  );
  const flagXs = input.learners.map((learner, index) => {
    const targetX = getSharedExperimentTargetX(
      learner.predictionDistance,
      input.track.maximum,
    );
    const progress = _getTravelProgress(
      theme,
      frame,
      36 + index * staggerStep,
      12,
    );
    return _mix(progress, 450, targetX);
  });
  return {
    frame,
    observationVisible: frame >= 108,
    dropsVisible: frame >= 66,
    flagVisible: input.learners.map((_learner, index) => {
      return frame >= 36 + index * 6;
    }),
    flagXs,
    ballX: frame < 86 ? _mix(descent, 405, 450) : _mix(roll, 450, observedX),
    ballY: _mix(descent, 470, 490),
  };
}

/** Samples flag travel, ball roll, and reveal states across all 180 frames. */
export function getSharedExperimentTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SharedExperimentFramePose[] {
  const scales = createVideoMotionScalesFromTokens(theme.semantic.motion);
  const staggerStep = scales.scaleStagger(6);
  return LOOP_FRAMES.map((frame) => {
    return _buildPoseAtFrame(input, theme, frame, staggerStep);
  });
}
