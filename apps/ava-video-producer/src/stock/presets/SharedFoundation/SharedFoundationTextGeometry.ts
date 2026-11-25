import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Stock preset identity for Shared Foundation text slots. */
export const SHARED_FOUNDATION_ITEM = "shared-foundation";

/** Scaled stroke half-widths for Shared Foundation geometry. */
export type FoundationThemeMetrics = {
  approachStrokeHalf: number;
  supportStrokeHalf: number;
  groundStrokeHalf: number;
};

/** Visibility and vertical offsets across all animated parts at one frame. */
export type FoundationFramePose = {
  frame: number;
  connectorVisible: boolean;
  approachVisible: readonly boolean[];
  approachOffsetY: readonly number[];
  supportVisible: boolean;
  supportEndY: number;
  foundationVisible: boolean;
  groundVisible: boolean;
};

type FoundationDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  shapeNeighbor: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
};

type FoundationSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getProgress(
  theme: ResolvedVideoTheme,
  kind: "reveal" | "travel",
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

/** Returns scaled approach, support, and ground stroke half-widths. */
export function getFoundationThemeMetrics(
  theme: ResolvedVideoTheme,
): FoundationThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    approachStrokeHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    supportStrokeHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    groundStrokeHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
  };
}

/** Creates a non-text neighbor identity for Shared Foundation diagnostics. */
export function createFoundationNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: SHARED_FOUNDATION_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-shape or uncertified reveal/travel motion diagnostics. */
export function getFoundationSlotDiagnostic(
  options: Readonly<FoundationDiagnosticOptions>,
): FoundationSlotDiagnostic | undefined {
  const { theme, shapeNeighbor, motionNeighbor } = options;
  if (theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["reveal", "travel"],
    neighbors: [motionNeighbor],
  });
}

/** Samples connector, approaches, supports, and base across 180 frames. */
export function getFoundationTimelineFromTheme(
  theme: ResolvedVideoTheme,
): FoundationFramePose[] {
  const { motion } = theme.semantic;
  const scales = createVideoMotionScalesFromTokens(motion);
  const approachStagger = scales.scaleStagger(6);
  const heroFrames = motion.hero;
  const revealFrames = motion.reveal.duration ?? motion.panel;
  return LOOP_FRAMES.map((frame) => {
    const connectorVisible =
      _getProgress(theme, "reveal", frame, 12, heroFrames) > 0;
    const lift = _getProgress(theme, "travel", frame, 36, 36);
    const arrivals = [0, 1].map((index) => {
      return _getProgress(
        theme,
        "reveal",
        frame,
        12 + index * approachStagger,
        heroFrames,
      );
    });
    const reconnect = _getProgress(theme, "reveal", frame, 108, revealFrames);
    const foundationVisible = _getProgress(theme, "reveal", frame, 48, 24) > 0;
    const joining = _getProgress(theme, "travel", frame, 72, 36);
    return {
      frame,
      connectorVisible,
      approachVisible: arrivals.map((value) => {
        return value > 0;
      }),
      approachOffsetY: arrivals.map((value) => {
        return -40 * lift + 12 * (1 - value);
      }),
      supportVisible: reconnect > 0,
      supportEndY: 330 + 60 * reconnect,
      foundationVisible,
      groundVisible: foundationVisible && joining > 0,
    };
  });
}
