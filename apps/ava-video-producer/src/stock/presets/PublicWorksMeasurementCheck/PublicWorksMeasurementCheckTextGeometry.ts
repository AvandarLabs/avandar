import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../primitives/getBoundsClearedOfObstacles";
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

/** 2D point in authored Public Works Measurement Check viewBox coordinates. */
export type PublicWorksPoint = Readonly<{ x: number; y: number }>;

/** Primitive category for differential measurement obstacle attribution. */
export type PublicWorksObstacleKind = "plain" | "box" | "shape";

/** Motion curve kind driving an animated measurement obstacle. */
export type PublicWorksMotionKind = "travel" | "reveal";

/** Axis-aligned box obstacle tagged with sketch and motion sources. */
export type PublicWorksBoxObstacle = Readonly<{
  shape: "box";
  box: StockObstacleBox;
  kind: PublicWorksObstacleKind;
  motions: readonly PublicWorksMotionKind[];
}>;

/** Convex polygon obstacle tagged with sketch and motion sources. */
export type PublicWorksPolygonObstacle = Readonly<{
  shape: "polygon";
  points: readonly PublicWorksPoint[];
  kind: PublicWorksObstacleKind;
  motions: readonly PublicWorksMotionKind[];
}>;

/** Box or convex polygon obstacle tagged with sketch and motion sources. */
export type PublicWorksObstacle =
  | PublicWorksBoxObstacle
  | PublicWorksPolygonObstacle;

/** Diagnostic attribution payload attached to a measurement text slot. */
export type PublicWorksSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type PublicWorksDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds: readonly PublicWorksMotionKind[];
  motionNeighbor?: TextSlotIdentity;
};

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
  if (motionKinds.length === 0 || !motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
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
