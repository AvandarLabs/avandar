import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getIntersectedStockBounds } from "../../primitives/getIntersectedStockBounds";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import {
  STOCK_TEXT_CANVAS,
  getStockTextPaint,
} from "../../primitives/stockTextSlots";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./BoundedLocationDisplacement.schema";

/** Stock preset identity for Bounded Location Displacement text slots. */
export const BOUNDED_LOCATION_ITEM = "bounded-location-displacement";

/** Inner bounds of the retained local displacement map frame. */
export const LOCAL_MAP_INNER: StockTextRectangle = {
  x: 50.5,
  y: 174.5,
  width: 349,
  height: 249,
};

/** Inner bounds of the public approximate display map frame. */
export const PUBLIC_MAP_INNER: StockTextRectangle = {
  x: 485.5,
  y: 174.5,
  width: 409,
  height: 244,
};

/** Scaled local marker ring stroke half-width derived from the active theme. */
export type BoundedThemeMetrics = {
  ringStrokeHalf: number;
};

/** Local vector progress and public marker disclosure state at one frame. */
export type BoundedFramePose = {
  frame: number;
  offsetProgress: number;
  showPublicMarkers: boolean;
  publicOpacities: readonly number[];
};

type BoundedDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"reveal" | "travel">;
  motionNeighbor?: TextSlotIdentity;
};

type BoundedSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type CircleBoundsOptions = {
  slot: TextSlot;
  centerX: number;
  centerY: number;
  innerRadius: number;
  container: Readonly<StockTextRectangle>;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

/** Returns scaled local displaced ring stroke half-width from the theme. */
export function getBoundedThemeMetrics(
  theme: ResolvedVideoTheme,
): BoundedThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    ringStrokeHalf: scales.stroke(theme.semantic.stroke.hairline) / 2,
  };
}

/** Creates a non-text neighbor identity for Bounded Location diagnostics. */
export function createBoundedNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: BOUNDED_LOCATION_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion diagnostics. */
export function getBoundedSlotDiagnostic(
  options: Readonly<BoundedDiagnosticOptions>,
): BoundedSlotDiagnostic | undefined {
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
  if (!motionKinds || motionKinds.length === 0 || !motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}

/** Samples local vector growth and public marker opacity across 180 frames. */
export function getBoundedTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): BoundedFramePose[] {
  const { motion } = theme.semantic;
  const revealFrames = motion.reveal.duration ?? motion.panel;
  const { scaleStagger } = createVideoMotionScalesFromTokens(motion);
  const staggerStep = scaleStagger(2);
  return LOOP_FRAMES.map((frame) => {
    const offsetProgress = getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame: 13,
      authoredFrames: 57,
    });
    const publicOpacities = input.locations.map((_location, index) => {
      return getMotionEasingProgressFromTheme({
        theme,
        kind: "reveal",
        frame,
        startFrame: 70 + index * staggerStep,
        authoredFrames: revealFrames,
      });
    });
    return {
      frame,
      offsetProgress,
      showPublicMarkers: frame >= 71,
      publicOpacities,
    };
  });
}

/** Computes circle interior bounds intersected with the enclosing map frame. */
export function getBoundedCircleBounds(
  options: Readonly<CircleBoundsOptions>,
): StockTextRectangle {
  const { slot, centerX, centerY, innerRadius, container } = options;
  const paint = getStockTextPaint(slot);
  const maxDx = paint
    ? Math.max(Math.abs(paint.xMin - centerX), Math.abs(paint.xMax - centerX))
    : 0;
  const maxDy = paint
    ? Math.max(Math.abs(paint.yMin - centerY), Math.abs(paint.yMax - centerY))
    : 0;
  const halfWidth = Math.sqrt(Math.max(0, innerRadius ** 2 - maxDy ** 2));
  const halfHeight = Math.sqrt(Math.max(0, innerRadius ** 2 - maxDx ** 2));
  const circleBounds = getIntersectedStockBounds(STOCK_TEXT_CANVAS, {
    x: centerX - halfWidth,
    y: centerY - halfHeight,
    width: Math.max(0.01, halfWidth * 2),
    height: Math.max(0.01, halfHeight * 2),
  });
  return getIntersectedStockBounds(circleBounds, container);
}
