import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { TILE_CORNER } from "./lockShape";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  CheckedWrappedTextSlotContext,
  SingleLineTextSlot,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Stock preset identity for Ordered Lock Acquisition slots and neighbors. */
export const ORDERED_LOCK_ITEM = "ordered-lock-acquisition";
/** Half of the default 1 px stroke on resource trays and request tiles. */
export const BOX_HALF_STROKE = 0.5;
/** Corner radius constant re-exported for tray and request tile inset math. */
export const LOCK_TILE_CORNER = TILE_CORNER;
/** Left x-coordinate of the first resource tray and request tile column. */
export const TRAY_X_BASE = 340;
/** Horizontal spacing between canonical resource columns. */
export const TRAY_X_STEP = 260;
/** Top y-coordinate of each resource tray. */
export const TRAY_Y = 55;
/** Width of each resource tray. */
export const TRAY_WIDTH = 240;
/** Height of each resource tray. */
export const TRAY_HEIGHT = 84;
/** Center x-coordinate of the first exclusive lock key. */
export const KEY_X_BASE = 560;
/** Resting tray center y-coordinate of each exclusive lock key. */
export const KEY_REST_Y = 100;
/** Lowest acquisition center y-coordinate reached by each exclusive key. */
export const KEY_SECOND_OP_Y = 435;
/** Radius of each exclusive lock key circle before stroke expansion. */
export const KEY_RADIUS = 11;
/** Top y-coordinate of the first operation lane. */
export const OP_Y_BASE = 180;
/** Vertical spacing between the two operation lanes. */
export const OP_Y_STEP = 200;
/** Width of each request tile. */
export const TILE_WIDTH = 200;
/** Height of each request tile. */
export const TILE_HEIGHT = 94;
/** Maximum downward arc displacement when an out-of-order request lifts. */
export const TILE_LIFT_ARC = 100;
/** Left x-coordinate where early dashed reach lines start. */
export const REACH_START_X = 300;

/** Unsupported geometry diagnostic fields shared across lock preset slots. */
export type OrderedLockDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type SlotDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
  includeTravel?: boolean;
};

/** Returns the outer radius of one exclusive lock key including half-stroke. */
export function getLockKeyOuterRadius(theme: ResolvedVideoTheme): number {
  return (
    KEY_RADIUS +
    (theme.semantic.stroke.default * theme.semantic.stroke.scale) / 2
  );
}

/** Creates a canonical non-text neighbor identity for lock diagnostics. */
export function createLockNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: ORDERED_LOCK_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/**
 * Returns rough-box, rough-shape, and motion-easing diagnostics for one
 * `OrderedLockAcquisition` slot producer.
 */
export function getLockSlotDiagnostic({
  theme,
  boxNeighbor,
  shapeNeighbor,
  motionNeighbor,
  includeTravel = false,
}: Readonly<SlotDiagnosticOptions>): OrderedLockDiagnostic | undefined {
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
  const targetNeighbor = motionNeighbor ?? shapeNeighbor ?? boxNeighbor;
  if (!includeTravel || !targetNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel"],
    neighbors: [targetNeighbor],
  });
}

/**
 * Translates a checked wrapped request-tile slot and its local bounds to the
 * tile's current frame-local pose.
 */
export function translateWrappedLockSlot(
  slot: CheckedWrappedTextSlotContext,
  x: number,
  y: number,
): CheckedWrappedTextSlotContext {
  const dx = x - slot.x;
  const dy = y - slot.y;
  return {
    ...slot,
    x,
    y,
    availableBounds: slot.availableBounds
      ? {
          ...slot.availableBounds,
          x: slot.availableBounds.x + dx,
          y: slot.availableBounds.y + dy,
        }
      : undefined,
  };
}

/**
 * Translates a checked literal request-tile slot and its local bounds to the
 * tile's current frame-local pose.
 */
export function translateRawLockSlot(
  slot: SingleLineTextSlot,
  x: number,
  y: number,
): SingleLineTextSlot {
  const dx = x - slot.x;
  const dy = y - slot.y;
  return {
    ...slot,
    x,
    y,
    availableBounds: slot.availableBounds
      ? {
          ...slot.availableBounds,
          x: slot.availableBounds.x + dx,
          y: slot.availableBounds.y + dy,
        }
      : undefined,
  };
}
