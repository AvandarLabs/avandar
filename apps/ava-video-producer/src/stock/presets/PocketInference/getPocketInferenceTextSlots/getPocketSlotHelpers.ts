import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  POCKET_INFERENCE_ITEM,
  type PocketFramePose,
  type PocketSlotDiagnostic,
  type PocketThemeMetrics,
} from "../PocketInferenceTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockBoundsEdges } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../PocketInference.schema";

/** Shared context for declaring internal Pocket Inference text slots. */
export type PocketInternalSlotContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  metrics: PocketThemeMetrics;
  timeline: readonly PocketFramePose[];
};

/** Rounded container frame used to intersect text bounds with inner corners. */
export type PocketRoundedContainer = {
  left: number;
  top: number;
  width: number;
  height: number;
  radius: number;
  strokeHalf: number;
};

/** Seed fields shared by Pocket Inference wrapped slots. */
export type PocketSlotSeed = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: 12 | 14;
  maxLines: number;
  anchor?: "start" | "middle";
};

/** Computes inner horizontal and vertical bounds inside a rounded container. */
export function getPocketRoundedInnerBounds(
  slot: WrappedTextSlot,
  container: Readonly<PocketRoundedContainer>,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: container.width,
    height: container.height,
    radius: container.radius,
    stroke: container.strokeHalf,
    top: container.top,
  });
  const left = container.left + container.strokeHalf + inset;
  const right = container.left + container.width - container.strokeHalf - inset;
  const top = container.top + container.strokeHalf;
  const bottom = container.top + container.height - container.strokeHalf;
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

/** Intersects a non-empty list of rectangles onto the canvas bounds. */
export function getPocketIntersectedRectangles(
  rectangles: readonly StockTextRectangle[],
): StockTextRectangle {
  return rectangles.reduce<StockTextRectangle>((current, rectangle) => {
    return getIntersectedStockBounds(current, rectangle);
  }, rectangles[0] ?? STOCK_TEXT_CANVAS);
}

/** Converts a rectangle into four directional edges for obstacle clearing. */
export function getPocketEdgesFromRectangle(
  rectangle: Readonly<StockTextRectangle>,
): StockBoundsEdges {
  return {
    left: rectangle.x,
    top: rectangle.y,
    right: rectangle.x + rectangle.width,
    bottom: rectangle.y + rectangle.height,
  };
}

/** Creates an unclipped wrapped slot with full-canvas bounds. */
export function createPocketBaseSlot(
  seed: Readonly<PocketSlotSeed>,
  theme: ResolvedVideoTheme,
  diagnostic: PocketSlotDiagnostic | undefined,
): WrappedTextSlot {
  const labelSlot = getStockLabelSlot(
    theme,
    POCKET_INFERENCE_ITEM,
    seed.fieldPath,
    seed.text,
    seed.x,
    seed.y,
    seed.width,
    seed.fontSize,
    seed.maxLines,
  );
  return {
    ...labelSlot,
    ...(seed.anchor !== undefined ? { anchor: seed.anchor } : {}),
    ...diagnostic,
  };
}
