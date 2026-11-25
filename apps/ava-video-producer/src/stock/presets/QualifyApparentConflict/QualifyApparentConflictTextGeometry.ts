import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getStockSlotLineBounds } from "../../primitives/getStockSlotLineBounds";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { getStockTextPaint } from "../../primitives/stockTextSlots";
import type {
  ResolvedTypeStyle,
  ResolvedVideoTheme,
} from "../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./QualifyApparentConflict.schema";

/** Stock preset identity for Qualify Apparent Conflict slots. */
export const CONFLICT_ITEM = "qualify-apparent-conflict";
/** Horizontal center of the authored viewBox and central divider. */
export const CONFLICT_CENTER_X = 480;
/** Vertical coordinate of each statement's horizontal rule. */
export const CONFLICT_RULE_Y = 316;
/** Half-span of each statement's local horizontal rule. */
export const CONFLICT_RULE_HALF_SPAN = 180;
/** Top coordinate of the joining brace vertical tips. */
export const CONFLICT_BRACE_TIP_Y = 408;
/** Vertical coordinate of the joining brace horizontal bar. */
export const CONFLICT_BRACE_BAR_Y = 420;
const CONFLICT_BRACE_CUSP_Y = 434;
/** Left horizontal center of the joining brace vertical tip. */
export const CONFLICT_BRACE_LEFT_X = 250;
/** Right horizontal center of the joining brace vertical tip. */
export const CONFLICT_BRACE_RIGHT_X = 710;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});
const BRACE_CURVE_SAMPLES = Array.from({ length: 21 }, (_unused, index) => {
  return index / 20;
});

/** Scaled stroke half-width derived from the resolved theme. */
export type ConflictThemeMetrics = {
  defaultHalf: number;
};

/** 2D horizontal and vertical ink band in local or canvas coordinates. */
export type ConflictLineBand = {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
};

type ConflictStatementPose = {
  claimVisible: boolean;
  contextVisible: boolean;
  translateX: number;
};

/** Visibility and geometry snapshot for one frame of the 180-frame loop. */
export type ConflictFrameSnapshot = {
  openingVisible: boolean;
  markVisible: boolean;
  resolutionVisible: boolean;
  dividerVisible: boolean;
  dividerTop: number;
  dividerBottom: number;
  statements: [ConflictStatementPose, ConflictStatementPose];
};

type ConflictSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type ConflictDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"reveal" | "travel">;
  motionNeighbor?: TextSlotIdentity;
};

/** Returns scaled stroke half-widths from the resolved theme. */
export function getConflictThemeMetrics(
  theme: ResolvedVideoTheme,
): ConflictThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
  };
}

/** Builds the native `text.graphic.mark` role without unused style props. */
export function getConflictNativeMarkRole(
  theme: ResolvedVideoTheme,
): ResolvedTypeStyle {
  const markRole = theme.semantic.text.graphic.mark;
  return {
    ...markRole,
    fontStyle: undefined,
    letterSpacing: undefined,
    textTransform: undefined,
    fontVariantNumeric: undefined,
    strokeWidth: undefined,
    alpha: 1,
  };
}

/** Creates a non-text neighbor identity for apparent-conflict diagnostics. */
export function createConflictNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: CONFLICT_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Measures non-empty 2D line bands for single-line and wrapped slots. */
export function getConflictVerticalBands(slot: TextSlot): ConflictLineBand[] {
  if (slot.policy === "single-line") {
    const paint = getStockTextPaint(slot);
    return paint ? [paint] : [];
  }
  return getStockSlotLineBounds(slot);
}

/** Returns the exact outer bottom coordinate of the stroked joining brace. */
export function getConflictJoiningBraceBottom(defaultHalf: number): number {
  return BRACE_CURVE_SAMPLES.reduce(
    (maximum, parameter) => {
      const remaining = 1 - parameter;
      const normalY = remaining / Math.hypot(remaining, parameter);
      const curveOuterY =
        CONFLICT_BRACE_BAR_Y +
        (CONFLICT_BRACE_CUSP_Y - CONFLICT_BRACE_BAR_Y) * parameter * parameter +
        defaultHalf * normalY;
      return Math.max(maximum, curveOuterY);
    },
    Math.max(CONFLICT_BRACE_CUSP_Y, CONFLICT_BRACE_BAR_Y + defaultHalf),
  );
}

function _getStatementPose(
  theme: ResolvedVideoTheme,
  frame: number,
  index: 0 | 1,
  splitTravel: number,
): ConflictStatementPose {
  const { motion } = theme.semantic;
  const { scaleStagger } = createVideoMotionScalesFromTokens(motion);
  const arrival = getMotionEasingProgressFromTheme({
    theme,
    kind: "reveal",
    frame,
    startFrame: 12 + index * scaleStagger(6),
    authoredFrames: motion.hero,
  });
  const contextOpacity = getMotionEasingProgressFromTheme({
    theme,
    kind: "reveal",
    frame,
    startFrame: 60 + index * scaleStagger(4),
    authoredFrames: 24,
  });
  const baseStart = index === 1 ? 680 : 280;
  const baseEnd = index === 1 ? 710 : 250;
  const arrivalOffset = index === 1 ? 14 : -14;
  return {
    claimVisible: arrival > 0,
    contextVisible: arrival > 0 && contextOpacity > 0,
    translateX:
      baseStart +
      (baseEnd - baseStart) * splitTravel +
      arrivalOffset * (1 - arrival),
  };
}

function _getReveal(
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

function _getFrameSnapshot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
  revealDuration: number,
): ConflictFrameSnapshot {
  const { hero } = theme.semantic.motion;
  const openingIn = _getReveal(theme, frame, 12, hero);
  const openingOut = _getReveal(theme, frame, 84, hero);
  const dividerSplit = _getReveal(theme, frame, 48, 36);
  const statementSplit = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 48,
    authoredFrames: 36,
  });
  const resolution = _getReveal(theme, frame, 96, 24);
  const dividerFade = _getReveal(theme, frame, 108, revealDuration);
  return {
    openingVisible: openingIn * (1 - openingOut) > 0,
    markVisible: 1 - resolution > 0,
    resolutionVisible: resolution > 0,
    dividerVisible:
      dividerSplit * (input.showCentralDivider ? 1 : 1 - dividerFade) > 0,
    dividerTop: 270 + (130 - 270) * dividerSplit,
    dividerBottom: 270 + (410 - 270) * dividerSplit,
    statements: [
      _getStatementPose(theme, frame, 0, statementSplit),
      _getStatementPose(theme, frame, 1, statementSplit),
    ],
  };
}

/**
 * Evaluates frame-by-frame visibility, divider span, and statement horizontal
 * translations across all 180 loop frames without importing renderer hooks.
 */
export function getConflictFrameTimeline(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ConflictFrameSnapshot[] {
  const { motion } = theme.semantic;
  const revealDuration = motion.reveal.duration ?? motion.panel;
  return LOOP_FRAMES.map((frame) => {
    return _getFrameSnapshot(input, theme, frame, revealDuration);
  });
}

/** Returns rough-shape or uncertified motion diagnostics for one slot. */
export function getConflictSlotDiagnostic({
  theme,
  shapeNeighbor,
  motionKinds,
  motionNeighbor,
}: Readonly<ConflictDiagnosticOptions>): ConflictSlotDiagnostic | undefined {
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

type ConflictBoxEdges = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

/** Clamps a rectangle from four explicit edges while enforcing 0.01 px min. */
export function createConflictBounds(
  edges: Readonly<ConflictBoxEdges>,
): StockTextRectangle {
  return {
    x: edges.left,
    y: edges.top,
    width: Math.max(0.01, edges.right - edges.left),
    height: Math.max(0.01, edges.bottom - edges.top),
  };
}

/** Returns whether two open numeric intervals overlap. */
export function doConflictIntervalsOverlap(
  startA: number,
  endA: number,
  startB: number,
  endB: number,
): boolean {
  return endA > startB && startA < endB;
}
