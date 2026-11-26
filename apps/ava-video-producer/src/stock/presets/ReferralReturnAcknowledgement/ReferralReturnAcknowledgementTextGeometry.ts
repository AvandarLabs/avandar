import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "./ReferralReturnAcknowledgement.schema";

/** Stock preset identity for Referral Return Acknowledgement text slots. */
export const REFERRAL_RETURN_ITEM = "referral-return-acknowledgement";

/** Half-width of unscaled 1 px SVG strokes in referral return scenes. */
export const RETURN_UNIT_HALF_STROKE = 0.5;

/** A 2D point in Referral Return Acknowledgement viewBox coordinates. */
export type ReturnPoint = Readonly<{ x: number; y: number }>;

/** Motion easing categories that animate referral return geometry. */
export type ReturnMotionKind = "reveal" | "travel";

type ReturnBoxObstacle = Readonly<{
  shape: "box";
  box: StockObstacleBox;
  kind: "box" | "shape" | "static";
  motions: readonly ReturnMotionKind[];
}>;

type ReturnPolygonObstacle = Readonly<{
  shape: "polygon";
  points: readonly ReturnPoint[];
  kind: "box" | "shape" | "static";
  motions: readonly ReturnMotionKind[];
}>;

type ReturnCircleObstacle = Readonly<{
  shape: "circle";
  cx: number;
  cy: number;
  radius: number;
  kind: "box" | "shape" | "static";
  motions: readonly ReturnMotionKind[];
}>;

/** Obstacles with exact geometry, sketch kind, and motion tags. */
export type ReturnObstacle =
  | ReturnBoxObstacle
  | ReturnPolygonObstacle
  | ReturnCircleObstacle;

/** Scaled stroke half-widths and corner radii for referral return geometry. */
export type ReturnThemeMetrics = {
  personHalf: number;
  slipRadius: number;
};

/** Motion and state values for one referral lane at one integer frame. */
export type ReturnLanePose = {
  travel: number;
  x: number;
  y: number;
  returned: boolean;
  receiptProgress: number;
  receiptX: number;
  state: "closed" | "attendedOpen" | "waiting";
};

/** All referral lane poses at one integer frame. */
export type ReturnFramePose = {
  frame: number;
  lanes: ReturnLanePose[];
};

/** Geometry diagnostic fields attached to a wrapped referral return slot. */
export type ReturnSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type ReturnDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: readonly ReturnMotionKind[];
  motionNeighbor?: TextSlotIdentity;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getLanePoseAtFrame(
  input: Readonly<Input>,
  index: number,
  frame: number,
  theme: ResolvedVideoTheme,
  listStagger: number,
): ReturnLanePose {
  const referral = input.referrals[index];
  const travel = referral.attended
    ? getMotionEasingProgressFromTheme({
        theme,
        kind: "travel",
        frame,
        startFrame: 41 + index * listStagger,
        authoredFrames: 36,
      })
    : 0;
  const x = 180 + (650 - 180) * travel;
  const y = 162 + index * (input.showLedger ? 58 : 72);
  const returned = referral.acknowledged && frame >= 82 + index * 2;
  const receiptProgress = returned
    ? getMotionEasingProgressFromTheme({
        theme,
        kind: "travel",
        frame,
        startFrame: 82 + index * listStagger,
        authoredFrames: 23,
      })
    : 0;
  const receiptX = 616 + (228 - 616) * receiptProgress;
  const state: ReturnLanePose["state"] =
    returned && frame >= 105 + index * 2
      ? "closed"
      : travel === 1
        ? "attendedOpen"
        : "waiting";
  return { travel, x, y, returned, receiptProgress, receiptX, state };
}

/** Returns scaled stroke half-widths and radii for referral return geometry. */
export function getReturnThemeMetrics(
  theme: ResolvedVideoTheme,
): ReturnThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    personHalf: scales.stroke(2.5) / 3,
    slipRadius: scales.corner(2),
  };
}

/** Creates a non-text neighbor identity for referral return diagnostics. */
export function createReturnNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: REFERRAL_RETURN_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getReturnSlotDiagnostic(
  options: Readonly<ReturnDiagnosticOptions>,
): ReturnSlotDiagnostic | undefined {
  const {
    theme,
    boxNeighbor,
    shapeNeighbor,
    motionKinds = [],
    motionNeighbor,
  } = options;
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

/** Samples outward attendance travel and return receipts across 180 frames. */
export function getReturnTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ReturnFramePose[] {
  const { scaleStagger } = createVideoMotionScalesFromTokens(
    theme.semantic.motion,
  );
  const listStagger = scaleStagger(theme.semantic.motion.stagger.list);
  return LOOP_FRAMES.map((frame) => {
    return {
      frame,
      lanes: input.referrals.map((_referral, index) => {
        return _getLanePoseAtFrame(input, index, frame, theme, listStagger);
      }),
    };
  });
}
