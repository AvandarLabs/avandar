import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import {
  makeParcelEnvelopeGeometryFromParcel,
  type ParcelEnvelopeGeometry,
} from "./makeParcelEnvelopeGeometryFromParcel";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "./ParcelSetbackInset.schema";

/** Stock preset identity for Parcel Setback Inset text slots. */
export const PARCEL_SETBACK_ITEM = "parcel-setback-inset";

/** Scaled stroke half-widths used by Parcel Setback Inset shapes. */
export type ParcelThemeMetrics = {
  outlineHalf: number;
  defaultHalf: number;
  tickHalf: number;
  leaderHalf: number;
};

/** Projected footprint rectangle in authored viewBox coordinates. */
export type FootprintBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

/** 2D point in authored Parcel Setback Inset viewBox coordinates. */
export type ParcelPoint = Readonly<{ x: number; y: number }>;

/** Sketch primitive category for differential obstacle attribution. */
export type ParcelObstacleKind = "box" | "shape";

/** Motion curve kind driving an animated parcel obstacle. */
export type ParcelMotionKind = "travel" | "reveal";

/** Axis-aligned box obstacle tagged with sketch and motion sources. */
export type ParcelBoxObstacle = Readonly<{
  shape: "box";
  box: StockObstacleBox;
  kind: ParcelObstacleKind;
  motions: readonly ParcelMotionKind[];
}>;

/** Convex polygon obstacle tagged with sketch and motion sources. */
export type ParcelPolygonObstacle = Readonly<{
  shape: "polygon";
  points: readonly ParcelPoint[];
  kind: ParcelObstacleKind;
  motions: readonly ParcelMotionKind[];
}>;

/** Box or convex polygon obstacle tagged with sketch and motion sources. */
export type ParcelObstacle = ParcelBoxObstacle | ParcelPolygonObstacle;

/** Parcel envelope and lowering footprint state at one animation frame. */
export type ParcelFramePose = {
  frame: number;
  progress: number;
  placement: number;
  footprintOpacity: number;
  parcels: readonly ParcelEnvelopeGeometry[];
  footprint: FootprintBox;
};

/** Diagnostic attribution payload attached to a parcel text slot. */
export type ParcelSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type ParcelDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds: readonly ParcelMotionKind[];
  motionNeighbor?: TextSlotIdentity;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _createPoseForFrame(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  baseFootprint: Readonly<FootprintBox>,
  frame: number,
): ParcelFramePose {
  const progress = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 36,
    authoredFrames: 48,
  });
  const placement = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 84,
    authoredFrames: 24,
  });
  const footprintOpacity = getMotionEasingProgressFromTheme({
    theme,
    kind: "reveal",
    frame,
    startFrame: 78,
    authoredFrames: theme.semantic.motion.chip,
  });
  return {
    frame,
    progress,
    placement,
    footprintOpacity,
    parcels: input.parcels.map((parcel) => {
      return makeParcelEnvelopeGeometryFromParcel({
        parcel,
        setback: input.setback,
        progress,
      });
    }),
    footprint: {
      ...baseFootprint,
      y: baseFootprint.y - 32 * (1 - placement),
    },
  };
}

/** Returns scaled stroke half-widths from the active video theme. */
export function getParcelThemeMetrics(
  theme: ResolvedVideoTheme,
): ParcelThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    outlineHalf: scales.stroke(theme.semantic.stroke.outline) / 2,
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    tickHalf: scales.stroke(0.8) / 2,
    leaderHalf: 0.5,
  };
}

/** Creates a non-text neighbor identity for parcel geometry diagnostics. */
export function createParcelNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: PARCEL_SETBACK_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getParcelSlotDiagnostic(
  options: Readonly<ParcelDiagnosticOptions>,
): ParcelSlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, motionKinds, motionNeighbor } =
    options;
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

/** Samples parcel inset envelopes and structure footprint across 180 frames. */
export function getParcelTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ParcelFramePose[] {
  const baseFootprint: FootprintBox = {
    x: 70 + (input.placement.centerX - input.structure.width / 2) * 4.8,
    y: 160 + (input.placement.centerY - input.structure.height / 2) * 2.8,
    width: input.structure.width * 4.8,
    height: input.structure.height * 2.8,
  };
  return LOOP_FRAMES.map((frame) => {
    return _createPoseForFrame(input, theme, baseFootprint, frame);
  });
}
