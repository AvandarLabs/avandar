import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./PublicWorksMeasurementCheck.schema";

/** Stock preset identity for Public Works Measurement Check text slots. */
export const PUBLIC_WORKS_ITEM = "public-works-measurement-check";

/** Scaled stroke half-widths used by Public Works Measurement Check shapes. */
export type PublicWorksThemeMetrics = {
  unitHalf: number;
  heavyHalf: number;
  emphasisHalf: number;
  postHalf: number;
  personHalf: number;
};

/** Extending tape endpoint and difference reveal opacity at one frame. */
export type PublicWorksFramePose = {
  frame: number;
  endX: number;
  differenceOpacity: number;
};

type PublicWorksDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
};

type PublicWorksSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

/** Computes the signed observed-minus-promised measurement difference. */
export function getMeasurementDifferenceFromInput(
  input: Readonly<Input>,
): number {
  return Number(
    (input.observation.length - input.specification.length).toPrecision(12),
  );
}

/** Returns scaled stroke half-widths from the active video theme. */
export function getPublicWorksThemeMetrics(
  theme: ResolvedVideoTheme,
): PublicWorksThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    unitHalf: 0.5,
    heavyHalf: scales.stroke(theme.semantic.stroke.heavy) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    postHalf: scales.stroke(6) / 2,
    personHalf: scales.stroke(2.5) / 2,
  };
}

/** Creates a non-text neighbor identity for measurement diagnostics. */
export function createPublicWorksNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: PUBLIC_WORKS_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getPublicWorksSlotDiagnostic(
  options: Readonly<PublicWorksDiagnosticOptions>,
): PublicWorksSlotDiagnostic | undefined {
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
    kinds: ["travel", "reveal"],
    neighbors: [motionNeighbor],
  });
}

/** Samples tape extension and difference reveal opacity over 180 frames. */
export function getPublicWorksTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): PublicWorksFramePose[] {
  const { panel, reveal } = theme.semantic.motion;
  const revealDuration = reveal.duration ?? panel;
  return LOOP_FRAMES.map((frame) => {
    const extension = getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame: 36,
      authoredFrames: 72,
    });
    const differenceOpacity = getMotionEasingProgressFromTheme({
      theme,
      kind: "reveal",
      frame,
      startFrame: 108,
      authoredFrames: revealDuration,
    });
    return {
      frame,
      endX: 200 + input.observation.length * 65 * extension,
      differenceOpacity,
    };
  });
}
