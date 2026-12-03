import { propEq } from "@avandar/utils";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  CheckedWrappedTextSlotContext,
  SingleLineTextSlot,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./FilterSubscriptionScope.schema";

/** Stock preset identity for Filter Subscription Scope slots and neighbors. */
export const FILTER_SUBSCRIPTION_ITEM = "filter-subscription-scope";
/** Half of the default 1 px stroke on cards, sockets, and connectors. */
export const BOX_HALF_STROKE = 0.5;
/** Axis-aligned half-stroke projection of a 45-degree 1 px diagonal segment. */
export const CROSS_DIAG_HALF = 0.5 / Math.SQRT2;
/** Initial left x-coordinate of the sliding category filter strip. */
export const SOCKET_START_X = 48;
/** Settled left x-coordinate of the fixed category filter socket. */
export const SOCKET_SETTLED_X = 354;
/** Top y-coordinate of the filter socket and strip. */
export const SOCKET_Y = 102;
/** Width of the filter socket and strip. */
export const SOCKET_WIDTH = 250;
/** Height of the filter socket and strip. */
export const SOCKET_HEIGHT = 32;
/** Shared top x-coordinate where subscription connectors originate. */
export const CONNECTOR_SOURCE_X = 479;
/** Horizontal connector rail y-coordinate above view cards. */
export const CONNECTOR_BAR_Y = 136;
/** Top vertex y-coordinate of an unsubscribed view's cross mark. */
export const CROSS_TOP_Y = 125;
/** Half-width and half-height of an unsubscribed view's cross mark. */
export const CROSS_HALF_SPAN = 6;
/** Top y-coordinate of every subscription view card. */
export const VIEW_CARD_Y = 140;
/** Height of every subscription view card. */
export const VIEW_CARD_HEIGHT = 456;
/** Baseline y-coordinate of the first record row inside each view card. */
export const ROW_Y_BASE = 218;
/** Vertical spacing between record rows inside each view card. */
export const ROW_Y_STEP = 48;
/** Vertical offset from row baseline `y` to an exclusion mask's top edge. */
export const MASK_OFFSET_Y = 13;
/** Height of an exclusion mask rectangle. */
export const MASK_HEIGHT = 35;
/** Baseline y-coordinate of each view's summed value total. */
export const TOTAL_VALUE_Y = 506;
/** Baseline y-coordinate of each view's row count total. */
export const TOTAL_COUNT_Y = 560;

/** Unsupported geometry diagnostic fields shared across subscription slots. */
export type FilterSubscriptionDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

/** Horizontal geometry of one subscription view card. */
export type SubscriptionViewBox = {
  x: number;
  width: number;
  centerX: number;
};

/** Unfiltered and filtered total copy strings for one subscription view. */
export type SubscriptionViewTotals = {
  allValueText: string;
  selectedValueText: string;
  allCountText: string;
  selectedCountText: string;
};

type SlotDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
  includeTravel?: boolean;
  includeReveal?: boolean;
};

/** Returns the horizontal placement and center x-coordinate of one view. */
export function getSubscriptionViewBox(
  input: Readonly<Input>,
  viewIndex: number,
): SubscriptionViewBox {
  const step = 864 / input.views.length;
  const x = 48 + viewIndex * step;
  const width = step - 18;
  return { x, width, centerX: x + width / 2 };
}

/** Returns both unfiltered and filtered total strings for one view. */
export function getSubscriptionViewTotals(
  input: Readonly<Input>,
  view: Input["views"][number],
): SubscriptionViewTotals {
  const allSum = input.records.reduce((sum, record) => {
    return sum + record.value;
  }, 0);
  const filtered = view.subscribed
    ? input.records.filter(propEq("category", input.selectedCategory))
    : input.records;
  const selectedSum = filtered.reduce((sum, record) => {
    return sum + record.value;
  }, 0);
  return {
    allValueText: `${allSum} ${input.metric.valueUnit}`,
    selectedValueText: `${selectedSum} ${input.metric.valueUnit}`,
    allCountText: `${input.records.length} ${input.metric.countUnit}`,
    selectedCountText: `${filtered.length} ${input.metric.countUnit}`,
  };
}

/** Creates a canonical non-text neighbor identity for subscription checks. */
export function createSubscriptionNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: FILTER_SUBSCRIPTION_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/**
 * Returns rough-box, rough-shape, and motion-easing diagnostics for one
 * `FilterSubscriptionScope` slot producer.
 */
export function getSubscriptionSlotDiagnostic({
  theme,
  boxNeighbor,
  shapeNeighbor,
  motionNeighbor,
  includeTravel = false,
  includeReveal = false,
}: Readonly<SlotDiagnosticOptions>): FilterSubscriptionDiagnostic | undefined {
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
  const kinds: Array<"travel" | "reveal"> = [
    ...(includeTravel ? (["travel"] as const) : []),
    ...(includeReveal ? (["reveal"] as const) : []),
  ];
  const targetNeighbor = motionNeighbor ?? shapeNeighbor ?? boxNeighbor;
  if (kinds.length === 0 || !targetNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds,
    neighbors: [targetNeighbor],
  });
}

/**
 * Translates a checked literal subscription slot and its local bounds to the
 * current frame-local socket pose.
 */
export function translateRawSubscriptionSlot(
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

/**
 * Updates the active text of a checked view-total slot while preserving its
 * frame-invariant `envelopeTexts` witness set.
 */
export function withSubscriptionTotalText(
  slot: CheckedWrappedTextSlotContext,
  text: string,
): CheckedWrappedTextSlotContext {
  return { ...slot, text };
}
