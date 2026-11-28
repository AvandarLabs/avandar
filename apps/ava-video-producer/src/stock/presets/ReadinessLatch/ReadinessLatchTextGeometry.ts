import { prop } from "@avandar/utils";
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
import type { Input } from "./ReadinessLatch.schema";

/** Stock preset identity for Readiness Latch slots. */
export const READINESS_ITEM = "readiness-latch";
const READINESS_GATE_WIDTH = 5;
const READINESS_PIN_WIDTH = 6;
/** Authored result box width before theme scaling. */
export const READINESS_RESULT_WIDTH = 248;
/** Authored result box height before theme scaling. */
export const READINESS_RESULT_HEIGHT = 64;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

/** Scaled stroke halves and corner radius derived from the resolved theme. */
export type ReadinessThemeMetrics = {
  defaultHalf: number;
  gateHalf: number;
  pinHalf: number;
  cellRadius: number;
};

/** 2D horizontal and vertical ink band in canvas coordinates. */
export type ReadinessLineBand = {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
};

/** Result box and gate pose at one frame of the 180-frame loop. */
export type ReadinessFramePose = {
  frame: number;
  resultVisible: boolean;
  centerX: number;
  centerY: number;
  gateVisible: boolean;
  gateOpening: number;
};

type ReadinessSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type ReadinessDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"reveal" | "travel">;
  motionNeighbor?: TextSlotIdentity;
};

/** Returns scaled stroke halves and cell corner radius from the theme. */
export function getReadinessThemeMetrics(
  theme: ResolvedVideoTheme,
): ReadinessThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    gateHalf: scales.stroke(READINESS_GATE_WIDTH) / 2,
    pinHalf: scales.stroke(READINESS_PIN_WIDTH) / 2,
    cellRadius: scales.corner(theme.semantic.corner.cell),
  };
}

/** Builds the native weight-400 `text.graphic.data` role for work values. */
export function getReadinessNativeDataValueRole(
  theme: ResolvedVideoTheme,
): ResolvedTypeStyle {
  const dataRole = theme.semantic.text.graphic.data;
  return {
    ...dataRole,
    fontWeight: theme.atomic.fontWeight.regular,
    fontStyle: undefined,
    letterSpacing: undefined,
    textTransform: undefined,
    fontVariantNumeric: undefined,
    strokeWidth: undefined,
    alpha: 1,
  };
}

/** Returns orientation flag and track anchor for one participant. */
export function getReadinessParticipantAnchor(
  input: Readonly<Input>,
  index: number,
): { horizontal: boolean; x: number; y: number } {
  const horizontal = input.orientation === "horizontal";
  const count = input.participants.length;
  return {
    horizontal,
    x: horizontal ? 300 : 300 + (index * 584) / (count - 1),
    y: horizontal ? 135 + (index * 280) / (count - 1) : 300,
  };
}

/** Measures non-empty 2D line bands for single-line and wrapped slots. */
export function getReadinessVerticalBands(slot: TextSlot): ReadinessLineBand[] {
  if (slot.policy === "single-line") {
    const paint = getStockTextPaint(slot);
    return paint ? [paint] : [];
  }
  return getStockSlotLineBounds(slot);
}

/** Creates a non-text neighbor identity for readiness diagnostics. */
export function createReadinessNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: READINESS_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion diagnostics. */
export function getReadinessSlotDiagnostic({
  theme,
  boxNeighbor,
  shapeNeighbor,
  motionKinds,
  motionNeighbor,
}: Readonly<ReadinessDiagnosticOptions>): ReadinessSlotDiagnostic | undefined {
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

type ReadinessBoxEdges = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

/** Clamps a rectangle from four explicit edges while enforcing 0.01 px min. */
export function createReadinessBounds(
  edges: Readonly<ReadinessBoxEdges>,
): StockTextRectangle {
  return {
    x: edges.left,
    y: edges.top,
    width: Math.max(0.01, edges.right - edges.left),
    height: Math.max(0.01, edges.bottom - edges.top),
  };
}

/** Returns whether two open numeric intervals overlap. */
export function doReadinessIntervalsOverlap(
  startA: number,
  endA: number,
  startB: number,
  endB: number,
): boolean {
  return endA > startB && startA < endB;
}

function _getRamp(
  theme: ResolvedVideoTheme,
  kind: "reveal" | "travel",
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

function _getFramePose(
  theme: ResolvedVideoTheme,
  frame: number,
  horizontal: boolean,
  allReady: boolean,
  revealDuration: number,
): ReadinessFramePose {
  const { whip } = theme.semantic.motion;
  const gateVisible = _getRamp(theme, "reveal", frame, 20, revealDuration) > 0;
  const resultVisible =
    _getRamp(theme, "reveal", frame, 22, revealDuration) > 0;
  const gateOpening = allReady
    ? _getRamp(theme, "travel", frame, 122, whip)
    : 0;
  const release = allReady ? _getRamp(theme, "travel", frame, 130, 16) : 0;
  return {
    frame,
    resultVisible,
    centerX: horizontal ? 500 + 300 * release : 150,
    centerY: horizontal ? 500 : 350 + 135 * release,
    gateVisible,
    gateOpening,
  };
}

/** Evaluates result box and gate poses across all 180 loop frames. */
export function getReadinessFramePoses(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ReadinessFramePose[] {
  const horizontal = input.orientation === "horizontal";
  const allReady = input.participants.every(prop("ready"));
  const { motion } = theme.semantic;
  const revealDuration = motion.reveal.duration ?? motion.panel;
  return LOOP_FRAMES.map((frame) => {
    return _getFramePose(theme, frame, horizontal, allReady, revealDuration);
  });
}
