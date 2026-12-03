import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { projectGlobePoint } from "../../geography/projectGlobePoint/projectGlobePoint";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { makeIncidentLeaderFromPoints } from "./makeIncidentLeaderFromPoints";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./FictionalConflictGlobe.schema";

/** Stock preset identity for Fictional Conflict Globe text slots. */
export const CONFLICT_GLOBE_ITEM = "fictional-conflict-globe";

/** Half-width of unscaled 1 px SVG strokes in Fictional Conflict Globe. */
export const GLOBE_UNIT_HALF_STROKE = 0.5;

/** 2D SVG point in authored viewBox coordinates. */
export type GlobePoint = Readonly<{ x: number; y: number }>;

/** Scaled stroke half-widths for Fictional Conflict Globe geometry. */
export type GlobeThemeMetrics = Readonly<{
  emphasisHalf: number;
  surfaceHalf: number;
}>;

/** Projected incident visibility and coordinates at one animation frame. */
export type GlobeIncidentPose = Readonly<{
  index: number;
  visible: boolean;
  x: number;
  y: number;
  leaderPath: string | undefined;
}>;

/** Globe longitude and projected incident markers sampled at one frame. */
export type GlobeFramePose = Readonly<{
  frame: number;
  visible: boolean;
  longitude: number;
  incidents: readonly GlobeIncidentPose[];
}>;

/** Geometry diagnostic fields attached to a globe text slot. */
export type GlobeSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type GlobeDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _sampleIncidentPose(
  input: Readonly<Input>,
  longitude: number,
  incident: Input["incidents"][number],
  index: number,
): GlobeIncidentPose {
  const projected = projectGlobePoint({
    ...incident,
    centerLongitude: longitude,
    centerLatitude: 0,
    radius: 195,
  });
  const x = 390 + projected.x;
  const y = 285 + projected.y;
  const leaderPath =
    projected.visible && input.showLabels
      ? makeIncidentLeaderFromPoints({
          incident,
          incidents: input.incidents,
          longitude,
          x,
          y,
          labelY: 145 + index * 100,
        })
      : undefined;
  return { index, visible: projected.visible, x, y, leaderPath };
}

/** Returns scaled stroke half-widths from the active theme. */
export function getGlobeThemeMetrics(
  theme: ResolvedVideoTheme,
): GlobeThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    surfaceHalf: Math.max(GLOBE_UNIT_HALF_STROKE, scales.stroke(0.7) / 2),
  };
}

/** Creates a non-text neighbor identity for globe geometry diagnostics. */
export function createGlobeNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: CONFLICT_GLOBE_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-shape or uncertified travel easing diagnostics. */
export function getGlobeSlotDiagnostic(
  options: Readonly<GlobeDiagnosticOptions>,
): GlobeSlotDiagnostic | undefined {
  const { theme, shapeNeighbor, motionNeighbor } = options;
  if (shapeNeighbor && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  if (!motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel"],
    neighbors: [motionNeighbor],
  });
}

/** Samples globe rotation, incident markers, and leaders across 180 frames. */
export function getGlobeTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): GlobeFramePose[] {
  const sweep =
    ((input.longitudeSweep.end - input.longitudeSweep.start + 540) % 360) - 180;
  const hero = theme.semantic.motion.hero;
  return LOOP_FRAMES.map((frame) => {
    const opacity = getMotionEasingProgressFromTheme({
      theme,
      kind: "reveal",
      frame,
      startFrame: 12,
      authoredFrames: hero,
    });
    const sweepProgress = getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame: 24,
      authoredFrames: 84,
    });
    const longitude = input.longitudeSweep.start + sweep * sweepProgress;
    const incidents = input.incidents.map((incident, index) => {
      return _sampleIncidentPose(input, longitude, incident, index);
    });
    return { frame, visible: opacity > 0, longitude, incidents };
  });
}
