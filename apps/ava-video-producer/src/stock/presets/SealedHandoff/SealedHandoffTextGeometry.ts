import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./SealedHandoff.schema";

/** Stock preset identity for Sealed Handoff text slots. */
export const SEALED_HANDOFF_ITEM = "sealed-handoff";

/** Scaled corner radius for the envelope box of Sealed Handoff. */
export type SealedThemeMetrics = {
  envelopeCornerRadius: number;
};

/** Envelope translation, flap fold, and brief position at one loop frame. */
export type SealedFramePose = {
  frame: number;
  envelopeX: number;
  envelopeY: number;
  briefPaperY: number;
  lowerTipY: number;
  finalFlapTipY: number;
  showFinalFlap: boolean;
  showAddress: boolean;
};

type SealedDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
};

type SealedSlotDiagnostic = Pick<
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

/** Returns scaled envelope corner radius from the active theme. */
export function getSealedThemeMetrics(
  theme: ResolvedVideoTheme,
): SealedThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return { envelopeCornerRadius: scales.corner(3) };
}

/** Creates a non-text neighbor identity for Sealed Handoff diagnostics. */
export function createSealedNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: SEALED_HANDOFF_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion diagnostics. */
export function getSealedSlotDiagnostic(
  options: Readonly<SealedDiagnosticOptions>,
): SealedSlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, motionNeighbor } = options;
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
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["reveal", "travel"],
    neighbors: [motionNeighbor],
  });
}

/** Samples envelope, brief, flap, and address state across 180 loop frames. */
export function getSealedTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SealedFramePose[] {
  const { motion } = theme.semantic;
  const revealFrames = motion.reveal.duration ?? motion.panel;
  return LOOP_FRAMES.map((frame) => {
    const travel = _getProgress(theme, "travel", frame, 72, 36);
    const briefProgress = _getProgress(
      theme,
      "reveal",
      frame,
      36,
      revealFrames,
    );
    const lowerProgress = briefProgress;
    const finalProgress = _getProgress(theme, "reveal", frame, 56, 10);
    const opening =
      input.revealRule === "recipient"
        ? _getProgress(theme, "reveal", frame, 120, 16)
        : 0;
    return {
      frame,
      envelopeX: 64 + (336 - 64) * travel,
      envelopeY: 230 - 35 * Math.sin(travel * Math.PI),
      briefPaperY: -54 + 70 * briefProgress,
      lowerTipY: 350 + (134 - 350) * lowerProgress * (1 - opening),
      finalFlapTipY: -84 + (134 - -84) * finalProgress * (1 - opening),
      showFinalFlap: frame >= 56,
      showAddress:
        frame >= 66 && (input.revealRule !== "recipient" || frame <= 120),
    };
  });
}
