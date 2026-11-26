import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type {
  ResolvedTypeStyle,
  ResolvedVideoTheme,
} from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "./MissedVisitReconnect.schema";

/** Stock preset identity for Missed Visit Reconnect text slots. */
export const MISSED_VISIT_ITEM = "missed-visit-reconnect";
/** Half stroke width of default 1 px SVG outlines in this preset. */
export const MISSED_VISIT_STROKE_HALF = 0.5;
/** Ordered exclusive outcome categories rendered in the reconnect ledger. */
export const MISSED_VISIT_OUTCOMES = [
  "unreached",
  "contacted",
  "booked",
  "attended",
] as const;

/** Two-dimensional point in authored viewBox coordinates. */
export type MissedVisitPoint = Readonly<{ x: number; y: number }>;

/** Scaled stroke halves derived from the resolved theme for glyphs. */
export type MissedVisitThemeMetrics = {
  defaultStrokeHalf: number;
  personStrokeHalf: number;
};

/** Worker, returning person, and booking tab positions at one loop frame. */
export type MissedVisitFramePose = {
  frame: number;
  workerY: number;
  returningPersonX: readonly number[];
  bookingTabX: ReadonlyArray<number | undefined>;
};

type MissedVisitBoxObstacle = Readonly<{
  shape: "box";
  box: StockObstacleBox;
  kind: "box" | "shape" | "plain";
  motion?: "travel" | "entrance";
}>;

type MissedVisitPolygonObstacle = Readonly<{
  shape: "polygon";
  points: readonly MissedVisitPoint[];
  kind: "box" | "shape" | "plain";
  motion?: "travel" | "entrance";
}>;

/** Exact 2D obstacle primitive with sketch and motion attribution tags. */
export type MissedVisitObstacle =
  | MissedVisitBoxObstacle
  | MissedVisitPolygonObstacle;

/** Unsupported-geometry diagnostic fields for Missed Visit Reconnect slots. */
export type MissedVisitSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type MissedVisitDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"travel" | "entrance">;
  motionNeighbor?: TextSlotIdentity;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getWorkerYAtFrame(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
  workerStepStagger: number,
): number {
  return input.cases.reduce((position, _item, index) => {
    const progress = getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame: 39 + index * workerStepStagger,
      authoredFrames: 7,
    });
    return position + (160 + index * 48 - position) * progress;
  }, 160);
}

/** Returns scaled object and person stroke halves from the active theme. */
export function getMissedVisitThemeMetrics(
  theme: ResolvedVideoTheme,
): MissedVisitThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultStrokeHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    personStrokeHalf: scales.stroke(2.5) / 2,
  };
}

/** Returns the native `text.graphic.label` role without unused style props. */
export function getMissedVisitNativeLabelRole(
  theme: ResolvedVideoTheme,
): ResolvedTypeStyle {
  return {
    ...theme.semantic.text.graphic.label,
    fontStyle: undefined,
    letterSpacing: undefined,
    textTransform: undefined,
    fontVariantNumeric: undefined,
    strokeWidth: undefined,
    alpha: 1,
  };
}

/** Creates a non-text neighbor identity for reconnect diagnostics. */
export function createMissedVisitNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return { item: MISSED_VISIT_ITEM, slotId, fieldPath: [], tokenPath };
}

/** Returns rough-box, rough-shape, or uncertified motion diagnostics. */
export function getMissedVisitSlotDiagnostic({
  theme,
  boxNeighbor,
  shapeNeighbor,
  motionKinds,
  motionNeighbor,
}: Readonly<MissedVisitDiagnosticOptions>):
  | MissedVisitSlotDiagnostic
  | undefined {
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
  if (!motionKinds || motionKinds.length === 0 || !motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}

/** Samples worker, returning person, and booking poses over 180 loop frames. */
export function getMissedVisitTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): MissedVisitFramePose[] {
  const { scaleStagger } = createVideoMotionScalesFromTokens(
    theme.semantic.motion,
  );
  const workerStepStagger = scaleStagger(9);
  const listStagger = scaleStagger(theme.semantic.motion.stagger.list);
  const sheetFrames = theme.semantic.motion.sheet;
  return LOOP_FRAMES.map((frame) => {
    const workerY = _getWorkerYAtFrame(input, theme, frame, workerStepStagger);
    const returningPersonX = input.cases.map((item, index) => {
      if (item.outcome !== "attended") {
        return 240;
      }
      const returnProgress = getMotionEasingProgressFromTheme({
        theme,
        kind: "travel",
        frame,
        startFrame: 91 + index * listStagger,
        authoredFrames: sheetFrames,
      });
      return 240 + 590 * returnProgress;
    });
    const bookingTabX = input.cases.map((item, index) => {
      if (item.outcome !== "booked") {
        return undefined;
      }
      const tabProgress = getMotionEasingProgressFromTheme({
        theme,
        kind: "entrance",
        frame,
        startFrame: 79 + index * listStagger,
        authoredFrames: 14,
      });
      return 310 + 250 * tabProgress;
    });
    return { frame, workerY, returningPersonX, bookingTabX };
  });
}
