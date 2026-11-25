import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ContributionWeave.schema";

/** Stock preset identity for Contribution Weave text slots. */
export const CONTRIBUTION_WEAVE_ITEM = "contribution-weave";

/** Scaled loom border half-stroke for Contribution Weave. */
export type WeaveThemeMetrics = {
  loomStrokeHalf: number;
};

/** Visibility and band dimensions at one loop frame. */
export type WeaveFramePose = {
  frame: number;
  loomVisible: boolean;
  warpVisible: readonly boolean[];
  weftVisible: readonly boolean[];
  warpHeights: readonly number[];
  weftWidths: readonly number[];
};

type WeaveDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
  motionKinds: ReadonlyArray<"entrance" | "travel" | "reveal">;
};

type WeaveSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getProgress(
  theme: ResolvedVideoTheme,
  kind: "entrance" | "travel" | "reveal",
  frame: number,
  startFrame: number,
  authoredFrames: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind,
    frame,
    startFrame,
    authoredFrames,
  });
}

/** Returns scaled loom stroke half-width from the active theme. */
export function getWeaveThemeMetrics(
  theme: ResolvedVideoTheme,
): WeaveThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return { loomStrokeHalf: scales.stroke(5) / 2 };
}

/** Creates a non-text neighbor identity for weave geometry diagnostics. */
export function createWeaveNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: CONTRIBUTION_WEAVE_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box or uncertified entrance/travel/reveal diagnostics. */
export function getWeaveSlotDiagnostic(
  options: Readonly<WeaveDiagnosticOptions>,
): WeaveSlotDiagnostic | undefined {
  const { theme, boxNeighbor, motionNeighbor, motionKinds } = options;
  if (boxNeighbor && theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [boxNeighbor],
    };
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}

/** Samples loom, warp, and weft visibility and geometry across 180 frames. */
export function getWeaveTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WeaveFramePose[] {
  const { motion } = theme.semantic;
  const scales = createVideoMotionScalesFromTokens(motion);
  const staggerList = scales.scaleStagger(motion.stagger.list);
  const passStep = scales.scale(24);
  const revealAuthoredFrames = motion.reveal.duration ?? motion.panel;
  return LOOP_FRAMES.map((frame) => {
    const loomVisible =
      _getProgress(theme, "reveal", frame, 12, revealAuthoredFrames) > 0;
    const warpVisible = input.warp.map((_item, index) => {
      return (
        _getProgress(theme, "reveal", frame, 14 + index * staggerList, 10) > 0
      );
    });
    const warpHeights = input.warp.map((_item, index) => {
      return (
        300 *
        _getProgress(theme, "entrance", frame, 18 + index * staggerList, 14)
      );
    });
    const weftVisible = input.weft.map((_item, index) => {
      return (
        _getProgress(theme, "reveal", frame, 20 + index * staggerList, 10) > 0
      );
    });
    const weftWidths = input.weft.map((_item, index) => {
      return (
        530 * _getProgress(theme, "travel", frame, 36 + index * passStep, 24)
      );
    });
    return {
      frame,
      loomVisible,
      warpVisible,
      weftVisible,
      warpHeights,
      weftWidths,
    };
  });
}
