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

type MissedVisitDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"travel" | "entrance">;
  motionNeighbor?: TextSlotIdentity;
};

type MissedVisitSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type Point = Readonly<{ x: number; y: number }>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});
const STROKE_MITER_LIMIT = 4;

function _getMiterVertexOffset(
  previous: Point,
  vertex: Point,
  next: Point,
  halfStroke: number,
): { x: number; y: number } {
  const inLen = Math.hypot(previous.x - vertex.x, previous.y - vertex.y);
  const outLen = Math.hypot(next.x - vertex.x, next.y - vertex.y);
  if (inLen === 0 || outLen === 0) {
    return { x: 0, y: 0 };
  }
  const unitInX = (previous.x - vertex.x) / inLen;
  const unitInY = (previous.y - vertex.y) / inLen;
  const unitOutX = (next.x - vertex.x) / outLen;
  const unitOutY = (next.y - vertex.y) / outLen;
  const sinHalfAngle = Math.hypot(unitInX - unitOutX, unitInY - unitOutY) / 2;
  if (sinHalfAngle <= 0 || 1 / sinHalfAngle > STROKE_MITER_LIMIT) {
    return { x: 0, y: 0 };
  }
  const bx = -(unitInX + unitOutX);
  const by = -(unitInY + unitOutY);
  const bLen = Math.hypot(bx, by);
  if (bLen === 0) {
    return { x: 0, y: 0 };
  }
  const dist = halfStroke / sinHalfAngle;
  return { x: (bx / bLen) * dist, y: (by / bLen) * dist };
}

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

/** Returns rough-shape or uncertified motion easing diagnostics. */
export function getMissedVisitSlotDiagnostic({
  theme,
  shapeNeighbor,
  motionKinds,
  motionNeighbor,
}: Readonly<MissedVisitDiagnosticOptions>):
  | MissedVisitSlotDiagnostic
  | undefined {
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

/** Returns exact SVG bounding box of the clinic door including roof miter. */
export function getMissedVisitClinicDoorBox(): StockObstacleBox {
  const peak = _getMiterVertexOffset(
    { x: 760, y: 130 },
    { x: 925, y: 105 },
    { x: 925, y: 450 },
    MISSED_VISIT_STROKE_HALF,
  );
  return {
    xMin: 760 - MISSED_VISIT_STROKE_HALF,
    xMax: Math.max(925 + MISSED_VISIT_STROKE_HALF, 925 + peak.x),
    yMin: Math.min(105 - MISSED_VISIT_STROKE_HALF, 105 + peak.y),
    yMax: 450 + MISSED_VISIT_STROKE_HALF,
  };
}

/** Returns exact SVG bounding box of the calendar frame and binding rings. */
export function getMissedVisitCalendarBox(): StockObstacleBox {
  return {
    xMin: 500 - MISSED_VISIT_STROKE_HALF,
    xMax: 700 + MISSED_VISIT_STROKE_HALF,
    yMin: 120,
    yMax: 450 + MISSED_VISIT_STROKE_HALF,
  };
}

/** Returns the bounding box of one row's home building glyph. */
export function getMissedVisitBuildingBox(
  rowY: number,
  defaultStrokeHalf: number,
): StockObstacleBox {
  const scale = 26 / 48;
  return {
    xMin: 205 - (23 + defaultStrokeHalf) * scale,
    xMax: 205 + (23 + defaultStrokeHalf) * scale,
    yMin: rowY - (22 + defaultStrokeHalf) * scale,
    yMax: rowY + (21 + defaultStrokeHalf) * scale,
  };
}

/** Returns exact SVG bounding box of one outcome symbol at `(x, y)`. */
export function getMissedVisitOutcomeMarkBox(
  outcome: Input["cases"][number]["outcome"],
  x: number,
  y: number,
): StockObstacleBox {
  const shift = x - 395;
  const half = MISSED_VISIT_STROKE_HALF;
  if (outcome === "unreached" || outcome === "booked") {
    const [x0, x1, dy] =
      outcome === "unreached" ? [390, 400, 5] : [390, 405, 8];
    return {
      xMin: shift + x0 - half,
      xMax: shift + x1 + half,
      yMin: y - dy - half,
      yMax: y + dy + half,
    };
  }
  const isContacted = outcome === "contacted";
  const miter = _getMiterVertexOffset(
    isContacted ? { x: 397, y: y + 5 } : { x: 388, y },
    isContacted ? { x: 392, y: y + 10 } : { x: 394, y: y + 6 },
    isContacted ? { x: 392, y: y + 5 } : { x: 406, y: y - 7 },
    half,
  );
  const [x0, x1, bot] = isContacted ? [387, 407, 10] : [388, 406, 6];
  return {
    xMin: shift + x0 - half,
    xMax: shift + x1 + half,
    yMin: y - 7 - half,
    yMax: Math.max(y + bot + half, y + bot + miter.y),
  };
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
