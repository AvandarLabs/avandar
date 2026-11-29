import { getRoundedRectInsetFromTextSlot } from "../../primitives/getRoundedRectInsetFromTextSlot";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { getStockTextSlot } from "../../primitives/stockTextSlots";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  CheckedWrappedTextSlotContext,
  StockTextRectangle,
  TextSlot,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Stock preset identity for Cache Reuse slots and neighbors. */
export const CACHE_REUSE_ITEM = "cache-reuse";
/** Half of the default 1 px stroke on requester, cache, and divider shapes. */
export const BOX_HALF_STROKE = 0.5;
/** Requester panel left x-coordinate. */
export const REQUESTER_X = 40;
/** Requester panel top y-coordinate. */
export const REQUESTER_Y = 185;
/** Requester panel width. */
export const REQUESTER_WIDTH = 300;
/** Requester panel height. */
export const REQUESTER_HEIGHT = 160;
/** Cache panel left x-coordinate. */
export const CACHE_PANEL_X = 410;
/** Cache panel top y-coordinate. */
export const CACHE_PANEL_Y = 185;
/** Cache panel width. */
export const CACHE_PANEL_WIDTH = 510;
/** Cache panel height. */
export const CACHE_PANEL_HEIGHT = 160;
/** Stored entry accent rule y-coordinate inside the cache panel. */
export const STORED_RULE_Y = 338;
/** Origin panel left x-coordinate. */
export const ORIGIN_X = 410;
/** Origin panel top y-coordinate. */
export const ORIGIN_Y = 365;
/** Origin panel width. */
export const ORIGIN_WIDTH = 510;
/** Origin panel height. */
export const ORIGIN_HEIGHT = 130;
/** Response divider centerline y-coordinate. */
export const RESPONSE_DIVIDER_Y = 520;

/** Unsupported geometry diagnostic fields shared across cache reuse slots. */
export type CacheReuseDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type PanelBoundsOptions = {
  slot: TextSlot;
  x: number;
  y: number;
  width: number;
  height: number;
  strokeHalf: number;
  cornerRadius: number;
  bottomY?: number;
};

type SlotDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
  includeReveal?: boolean;
};

/** Returns half of one scaled semantic stroke token width. */
export function getCacheStrokeHalf(
  theme: ResolvedVideoTheme,
  token: "default" | "emphasis",
): number {
  return (theme.semantic.stroke[token] * theme.semantic.stroke.scale) / 2;
}

/** Creates a canonical non-text neighbor identity for cache diagnostics. */
export function createCacheNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: CACHE_REUSE_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Selects one checked wrapped text slot from the provider list. */
export function getCheckedCacheWrappedSlot(
  slots: readonly TextSlot[] | undefined,
  slotId: string,
): CheckedWrappedTextSlotContext {
  if (!slots) {
    throw new Error("Missing stock text slots provider");
  }
  const slot = getStockTextSlot(slots, slotId);
  if (slot.policy === "single-line") {
    throw new Error(`Expected wrapped stock slot ${slotId}`);
  }
  return { ...slot, checked: true };
}

/**
 * Computes additive stroke and rounded-corner interior bounds for one rounded
 * `CacheReuse` panel (`requester`, `cache`, or `origin`).
 */
export function getCachePanelBounds({
  slot,
  x,
  y,
  width,
  height,
  strokeHalf,
  cornerRadius,
  bottomY,
}: Readonly<PanelBoundsOptions>): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width,
    height,
    radius: cornerRadius,
    stroke: strokeHalf,
    top: y,
  });
  const edgeInset = strokeHalf + inset;
  const left = x + edgeInset;
  const right = x + width - edgeInset;
  const top = y + strokeHalf;
  const bottom = Math.min(y + height - strokeHalf, bottomY ?? y + height);
  return {
    x: left,
    y: top,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - top),
  };
}

/**
 * Returns rough-box, rough-shape, and travel/reveal easing diagnostics for one
 * `CacheReuse` slot producer.
 */
export function getCacheSlotDiagnostic({
  theme,
  boxNeighbor,
  shapeNeighbor,
  motionNeighbor,
  includeReveal = false,
}: Readonly<SlotDiagnosticOptions>): CacheReuseDiagnostic | undefined {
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
  const targetNeighbor = motionNeighbor ?? boxNeighbor ?? shapeNeighbor;
  if (!includeReveal || !targetNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel", "reveal"],
    neighbors: [targetNeighbor],
  });
}
