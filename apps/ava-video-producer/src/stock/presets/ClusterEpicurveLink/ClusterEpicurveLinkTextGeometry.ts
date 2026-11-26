import { prop } from "@avandar/utils";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { getCasePositionsFromInput } from "./getCasePositionsFromInput";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ClusterEpicurveLink.schema";

/** Stock preset identity for Cluster Epicurve Link text slots. */
export const CLUSTER_EPICURVE_LINK_ITEM = "cluster-epicurve-link";

/** Lifted copy coordinates for one investigated case at a loop frame. */
export type ClusterLiftedPose = Readonly<{
  index: number;
  x: number;
  y: number;
}>;

/** Traveling progress, guide visibility, and lifted poses at one frame. */
export type ClusterFramePose = Readonly<{
  frame: number;
  progress: number;
  visibility: number;
  liftedByIndex: readonly ClusterLiftedPose[];
}>;

type ClusterDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"reveal" | "travel">;
  motionNeighbor?: TextSlotIdentity;
};

type ClusterSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _samplePose(
  positions: ReturnType<typeof getCasePositionsFromInput>,
  theme: ResolvedVideoTheme,
  revealFrames: number,
  frame: number,
): ClusterFramePose {
  const { motion } = theme.semantic;
  const progress = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 36,
    authoredFrames: 48,
  });
  const fadeIn = getMotionEasingProgressFromTheme({
    theme,
    kind: "reveal",
    frame,
    startFrame: 36,
    authoredFrames: motion.whip,
  });
  const fadeOut = getMotionEasingProgressFromTheme({
    theme,
    kind: "reveal",
    frame,
    startFrame: 84,
    authoredFrames: revealFrames,
  });
  const visibility = fadeIn * (1 - fadeOut);
  const liftedByIndex = positions
    .filter(prop("isInvestigated"))
    .map((position) => {
      return {
        index: position.index,
        x: position.mapX + (position.histogramX - position.mapX) * progress,
        y:
          position.mapY +
          (position.histogramY - 6 - position.mapY) * progress -
          18 * Math.sin(progress * Math.PI),
      };
    });
  return { frame, progress, visibility, liftedByIndex };
}

/** Creates a non-text neighbor identity for Cluster Epicurve Link slots. */
export function createClusterNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: CLUSTER_EPICURVE_LINK_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion curve diagnostics. */
export function getClusterSlotDiagnostic(
  options: Readonly<ClusterDiagnosticOptions>,
): ClusterSlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, motionKinds, motionNeighbor } =
    options;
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
  if (!motionKinds || motionKinds.length === 0 || !motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}

/** Samples lifted-case trajectories and visibility across 180 loop frames. */
export function getClusterTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ClusterFramePose[] {
  const positions = getCasePositionsFromInput(input);
  const { motion } = theme.semantic;
  const revealFrames = motion.reveal.duration ?? motion.panel;
  return LOOP_FRAMES.map((frame) => {
    return _samplePose(positions, theme, revealFrames, frame);
  });
}
