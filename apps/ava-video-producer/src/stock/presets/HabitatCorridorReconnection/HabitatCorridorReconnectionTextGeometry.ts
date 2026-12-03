import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { getRoutePointFromProgress } from "../../primitives/RoutePath/getRoutePointFromProgress";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./HabitatCorridorReconnection.schema";

/** Stock preset identity for Habitat Corridor Reconnection text slots. */
export const HABITAT_CORRIDOR_ITEM = "habitat-corridor-reconnection";

/** Half-width of unscaled 1 px SVG strokes in Habitat Corridor Reconnection. */
export const HABITAT_UNIT_HALF_STROKE = 0.5;

/** 2D point in authored viewBox coordinates. */
export type HabitatPoint = Readonly<{ x: number; y: number }>;

/** Scaled stroke half-widths derived from the active video theme. */
export type HabitatThemeMetrics = Readonly<{
  personHalf: number;
  handHalf: number;
  clearanceHalf: number;
  corridorHalf: number;
  defaultHalf: number;
}>;

/** Animated decision, bridge, traversal, and land-balance pose at one frame. */
export type HabitatFramePose = Readonly<{
  frame: number;
  handX: number;
  laid: number;
  crossing: number;
  raisedY: number;
  traversalMounted: boolean;
  markerX: number;
  markerY: number;
  balanceProgress: number;
}>;

/** Geometry diagnostic fields attached to a habitat text slot. */
export type HabitatSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type HabitatDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _sampleTravel(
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

function _getRouteWaypoints(
  input: Readonly<Input>,
  raisedY: number,
): Array<{ x: number; y: number }> {
  const width = STOCK_TEXT_CANVAS.width;
  const clampedY = Math.min(width, Math.max(0, raisedY));
  const forward = [
    { x: 240 / width, y: 300 / width },
    { x: 410 / width, y: 300 / width },
    { x: 440 / width, y: clampedY / width },
    { x: 520 / width, y: clampedY / width },
    { x: 550 / width, y: 300 / width },
    { x: 720 / width, y: 300 / width },
  ];
  return input.corridor.fromPatchId === input.patches[0].id
    ? forward
    : [...forward].reverse();
}

/** Returns scaled stroke half-widths from the active video theme. */
export function getHabitatThemeMetrics(
  theme: ResolvedVideoTheme,
): HabitatThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    personHalf: (scales.stroke(2.5) * (32 / 48)) / 2,
    handHalf: scales.stroke(2.5) / 2,
    clearanceHalf: scales.stroke(36) / 2,
    corridorHalf: scales.stroke(26) / 2,
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
  };
}

/** Creates a non-text neighbor identity for habitat geometry diagnostics. */
export function createHabitatNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: HABITAT_CORRIDOR_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified travel easing diagnostics. */
export function getHabitatSlotDiagnostic(
  options: Readonly<HabitatDiagnosticOptions>,
): HabitatSlotDiagnostic | undefined {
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
        kinds: ["travel"],
        neighbors: [motionNeighbor],
      })
    : undefined;
}

/** Samples decision hand, bridge elevation, traversal, and land balance. */
export function getHabitatTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): HabitatFramePose[] {
  const whip = theme.semantic.motion.whip;
  const canvasWidth = STOCK_TEXT_CANVAS.width;
  return LOOP_FRAMES.map((frame) => {
    const reach = _sampleTravel(theme, frame, 28, whip);
    const laid = _sampleTravel(theme, frame, 36, 22);
    const crossing = _sampleTravel(theme, frame, 58, 20);
    const raisedY = 300 + (250 - 300) * crossing;
    const progress = _sampleTravel(theme, frame, 82, 26);
    const clampedProgress = Math.min(1, Math.max(0, progress));
    const marker = getRoutePointFromProgress({
      points: _getRouteWaypoints(input, raisedY),
      progress: clampedProgress,
    });
    return {
      frame,
      handX: 449 + (480 - 449) * reach,
      laid,
      crossing,
      raisedY,
      traversalMounted: input.showIllustrativeTraversal && frame >= 82,
      markerX: marker.x * canvasWidth,
      markerY: marker.y * canvasWidth,
      balanceProgress: _sampleTravel(theme, frame, 36, 42),
    };
  });
}
