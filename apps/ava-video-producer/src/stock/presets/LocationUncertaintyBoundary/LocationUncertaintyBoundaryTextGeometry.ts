import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Stock preset identity for Location Uncertainty Boundary text slots. */
export const LOCATION_BOUNDARY_ITEM = "location-uncertainty-boundary";

/** Half-width of unscaled 1 px SVG strokes in Location Uncertainty Boundary. */
export const LOCATION_UNIT_HALF_STROKE = 0.5;

/** 2D point in authored viewBox coordinates. */
export type LocationPoint = Readonly<{ x: number; y: number }>;

/** Scaled stroke half-widths and chip corner radius from the active theme. */
export type LocationThemeMetrics = Readonly<{
  defaultHalf: number;
  outlineHalf: number;
  connectorHalf: number;
  chipRadius: number;
}>;

/** Footprint, district-lift, and accounting-bracket ramps at one frame. */
export type LocationFramePose = Readonly<{
  frame: number;
  footprintRamp: number;
  lift: number;
  bracketRamp: number;
}>;

/** Geometry diagnostic fields attached to a location text slot. */
export type LocationSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type LocationDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _sampleReveal(
  theme: ResolvedVideoTheme,
  frame: number,
  startFrame: number,
  authoredFrames: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind: "reveal",
    frame,
    startFrame,
    authoredFrames,
  });
}

/** Returns scaled stroke half-widths and chip corner radius from the theme. */
export function getLocationThemeMetrics(
  theme: ResolvedVideoTheme,
): LocationThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    outlineHalf: scales.stroke(theme.semantic.stroke.outline) / 2,
    connectorHalf: scales.stroke(0.8) / 2,
    chipRadius: scales.corner(theme.semantic.corner.chip),
  };
}

/** Creates a non-text neighbor identity for location geometry diagnostics. */
export function createLocationNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: LOCATION_BOUNDARY_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified reveal easing diagnostics. */
export function getLocationSlotDiagnostic(
  options: Readonly<LocationDiagnosticOptions>,
): LocationSlotDiagnostic | undefined {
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
  return motionNeighbor
    ? getUncertifiedMotionEasingFromTheme({
        theme,
        kinds: ["reveal"],
        neighbors: [motionNeighbor],
      })
    : undefined;
}

/** Samples footprint, district-lift, and bracket ramps across 180 frames. */
export function getLocationTimelineFromTheme(
  theme: ResolvedVideoTheme,
): LocationFramePose[] {
  return LOOP_FRAMES.map((frame) => {
    return {
      frame,
      footprintRamp: _sampleReveal(theme, frame, 36, 48),
      lift: _sampleReveal(theme, frame, 60, 36),
      bracketRamp: _sampleReveal(theme, frame, 72, 36),
    };
  });
}
