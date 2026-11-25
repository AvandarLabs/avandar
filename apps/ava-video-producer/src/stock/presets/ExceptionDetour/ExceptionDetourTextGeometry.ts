import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { cubicPoint } from "../../graphics-common/cubicPoint";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { DETOUR_CUE, DETOUR_FRAMES, RESOLVED_CUE } from "./exceptionTiming";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ExceptionDetour.schema";

/** Stock preset identity for Exception Detour text slots. */
export const EXCEPTION_DETOUR_ITEM = "exception-detour";

/** Half of the literal 1 px SVG stroke on outcome card and brackets. */
export const DETOUR_UNIT_HALF_STROKE = 0.5;

/** Scaled stroke half-widths and card corner radius for Exception Detour. */
export type DetourThemeMetrics = {
  emphasisHalf: number;
  heavyHalf: number;
  cardRadius: number;
};

/** Per-frame visibility, latch angle, draw progress, and moving case pose. */
export type DetourFramePose = {
  frame: number;
  ruleVisible: boolean;
  routeVisible: boolean;
  caseVisible: boolean;
  resolvedVisible: boolean;
  latchDegrees: number;
  routeDrawProgress: number;
  caseX: number;
  caseY: number;
};

type DetourDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor: TextSlotIdentity;
  shapeNeighbor: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
};

type DetourSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

const APPROACH_FRAMES = 24;

function _getProgress(
  theme: ResolvedVideoTheme,
  kind: "travel" | "entrance" | "reveal",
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

function _mix(progress: number, fromValue: number, toValue: number): number {
  return fromValue + (toValue - fromValue) * progress;
}

/** Returns scaled stroke half-widths and outcome card corner radius. */
export function getDetourThemeMetrics(
  theme: ResolvedVideoTheme,
): DetourThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const { stroke, corner } = theme.semantic;
  return {
    emphasisHalf: scales.stroke(stroke.emphasis) / 2,
    heavyHalf: scales.stroke(stroke.heavy) / 2,
    cardRadius: scales.corner(corner.card),
  };
}

/** Creates a non-text neighbor identity for Exception Detour diagnostics. */
export function createDetourNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: EXCEPTION_DETOUR_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-profile or uncertified travel/entrance/reveal diagnostics. */
export function getDetourSlotDiagnostic(
  options: Readonly<DetourDiagnosticOptions>,
): DetourSlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, motionNeighbor } = options;
  if (theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [boxNeighbor],
    };
  }
  if (theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel", "entrance", "reveal"],
    neighbors: [motionNeighbor],
  });
}

type FramePoseOptions = {
  theme: ResolvedVideoTheme;
  side: number;
  targetY: number;
  revealAuthored: number;
  frame: number;
};

function _getDetourFramePose(
  options: Readonly<FramePoseOptions>,
): DetourFramePose {
  const { theme, side, targetY, revealAuthored, frame } = options;
  const { motion } = theme.semantic;
  const approach = _getProgress(theme, "travel", frame, 24, APPROACH_FRAMES);
  const travel = _getProgress(
    theme,
    "travel",
    frame,
    DETOUR_CUE,
    DETOUR_FRAMES,
  );
  const point = cubicPoint({
    a: { x: 420, y: 300 },
    b: { x: 560, y: 300 },
    c: { x: 540, y: targetY },
    d: { x: 670, y: targetY },
    t: travel,
  });
  const opening = _getProgress(theme, "reveal", frame, 48, revealAuthored);
  return {
    frame,
    ruleVisible: _getProgress(theme, "reveal", frame, 12, motion.hero) > 0,
    routeVisible: _getProgress(theme, "reveal", frame, 48, motion.hero) > 0,
    caseVisible: _getProgress(theme, "reveal", frame, 24, revealAuthored) > 0,
    resolvedVisible:
      _getProgress(theme, "reveal", frame, RESOLVED_CUE, revealAuthored) > 0,
    latchDegrees: _mix(opening, 0, side * 62),
    routeDrawProgress: _getProgress(
      theme,
      "entrance",
      frame,
      DETOUR_CUE,
      DETOUR_FRAMES,
    ),
    caseX: frame < DETOUR_CUE ? _mix(approach, 100, 420) : point.x,
    caseY: point.y,
  };
}

/** Samples visibility, latch angle, route draw, and case pose per frame. */
export function getDetourTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): DetourFramePose[] {
  const { motion } = theme.semantic;
  const side = input.detourSide === "above" ? -1 : 1;
  const targetY = input.detourSide === "above" ? 180 : 420;
  const revealAuthored = motion.reveal.duration ?? motion.panel;
  return LOOP_FRAMES.map((frame) => {
    return _getDetourFramePose({
      theme,
      side,
      targetY,
      revealAuthored,
      frame,
    });
  });
}
