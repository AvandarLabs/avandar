import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../primitives/getBoundsClearedOfObstacles";

/** Stock preset identity for Population Normalized Map text slots. */
export const POPULATION_MAP_ITEM = "population-normalized-map";

/** Scaled stroke half-widths for Population Normalized Map shapes. */
export type PopulationThemeMetrics = {
  outlineHalf: number;
  unitHalf: number;
};

/** Lifted zone height and opacity ramps at one animation frame. */
export type PopulationFramePose = {
  frame: number;
  lift: number;
  shadeProgress: number;
  connectorOpacity: number;
  fractionOpacity: number;
};

/** 2D point in authored stock viewBox coordinates. */
export type PopulationPoint = Readonly<{ x: number; y: number }>;

/** Primitive category for differential map obstacle attribution. */
export type PopulationObstacleKind = "plain" | "shape";

/** Motion curve kind driving an animated map obstacle. */
export type PopulationMotionKind = "travel" | "entrance" | "reveal";

/** Axis-aligned box obstacle tagged with sketch and motion sources. */
export type PopulationBoxObstacle = Readonly<{
  shape: "box";
  box: StockObstacleBox;
  kind: PopulationObstacleKind;
  motions: readonly PopulationMotionKind[];
}>;

/** Convex polygon obstacle tagged with sketch and motion sources. */
export type PopulationPolygonObstacle = Readonly<{
  shape: "polygon";
  points: readonly PopulationPoint[];
  kind: PopulationObstacleKind;
  motions: readonly PopulationMotionKind[];
}>;

/** Box or convex polygon obstacle tagged with sketch and motion sources. */
export type PopulationObstacle =
  | PopulationBoxObstacle
  | PopulationPolygonObstacle;

/** Diagnostic attribution payload attached to a map text slot. */
export type PopulationSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type PopulationDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds: readonly PopulationMotionKind[];
  motionNeighbor?: TextSlotIdentity;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _createPoseForFrame(
  theme: ResolvedVideoTheme,
  frame: number,
): PopulationFramePose {
  const liftUp = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 36,
    authoredFrames: 36,
  });
  const liftDown = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 72,
    authoredFrames: 36,
  });
  const connectorOpacity = getMotionEasingProgressFromTheme({
    theme,
    kind: "entrance",
    frame,
    startFrame: 36,
    authoredFrames: 36,
  });
  const fractionOpacity = getMotionEasingProgressFromTheme({
    theme,
    kind: "reveal",
    frame,
    startFrame: 36,
    authoredFrames: 36,
  });
  return {
    frame,
    lift: 32 * liftUp * (1 - liftDown),
    shadeProgress: liftDown,
    connectorOpacity,
    fractionOpacity,
  };
}

/** Returns scaled stroke half-widths from the active video theme. */
export function getPopulationThemeMetrics(
  theme: ResolvedVideoTheme,
): PopulationThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    outlineHalf: scales.stroke(theme.semantic.stroke.outline) / 2,
    unitHalf: 0.5,
  };
}

/** Creates a non-text neighbor identity for map geometry diagnostics. */
export function createPopulationNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: POPULATION_MAP_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-shape or uncertified motion easing diagnostics. */
export function getPopulationSlotDiagnostic(
  options: Readonly<PopulationDiagnosticOptions>,
): PopulationSlotDiagnostic | undefined {
  const { theme, shapeNeighbor, motionKinds, motionNeighbor } = options;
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

/** Samples zone lift, shade, connector, and fraction ramps over 180 frames. */
export function getPopulationTimelineFromTheme(
  theme: ResolvedVideoTheme,
): PopulationFramePose[] {
  return LOOP_FRAMES.map((frame) => {
    return _createPoseForFrame(theme, frame);
  });
}
