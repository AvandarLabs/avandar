import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockLabelSlot,
  getStockRawSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  COORDINATION_ITEM,
  COORDINATION_UNIT_HALF_STROKE,
  type CoordinationFramePose,
  type CoordinationThemeMetrics,
} from "../CommunityCoordinationTableTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../CommunityCoordinationTable.schema";
import type { CoordinationObstacleSet } from "./getCoordinationObstacles";

/** Shared context for creating coordination text slot groups. */
export type CoordinationSlotContext = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  metrics: Readonly<CoordinationThemeMetrics>;
  timeline: readonly CoordinationFramePose[];
  obstacles: Readonly<CoordinationObstacleSet>;
};

function _getCardInnerRect(
  base: WrappedTextSlot,
  cardTop: number,
  chipRadius: number,
): StockTextRectangle {
  const unit = COORDINATION_UNIT_HALF_STROKE;
  const totalInset =
    unit +
    getRoundedRectInsetFromTextSlot({
      slot: base,
      width: 284,
      height: 54,
      radius: chipRadius,
      stroke: unit,
      top: cardTop,
    });
  return {
    x: 36 + totalInset,
    y: cardTop + unit,
    width: Math.max(0.01, 284 - totalInset * 2),
    height: Math.max(0.01, 54 - unit * 2),
  };
}

function _getCircleInnerBounds(
  slot: TextSlot,
  centerX: number,
  centerY: number,
  radius: number,
  strokeHalf: number,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: radius * 2,
    height: radius * 2,
    radius,
    stroke: strokeHalf,
    top: centerY - radius,
  });
  const totalInset = strokeHalf + inset;
  return {
    x: centerX - radius + totalInset,
    y: centerY - radius + strokeHalf,
    width: Math.max(0.01, radius * 2 - totalInset * 2),
    height: Math.max(0.01, radius * 2 - strokeHalf * 2),
  };
}

function _createPlaceKeySlot(
  theme: ResolvedVideoTheme,
  index: number,
  rowY: number,
): SingleLineTextSlot {
  const base = getStockRawSlot(theme, {
    item: COORDINATION_ITEM,
    slotId: `places.${index}.key`,
    fieldPath: ["places", index],
    text: String.fromCharCode(65 + index),
    x: 25,
    y: rowY,
    width: 18,
    anchor: "middle",
    nativeAttributes: true,
  });
  const bounds = _getCircleInnerBounds(
    base,
    25,
    rowY - 4,
    9,
    COORDINATION_UNIT_HALF_STROKE,
  );
  return {
    ...base,
    width: bounds.width,
    availableBounds: bounds,
  };
}

function _createPlaceNameSlot(
  theme: ResolvedVideoTheme,
  place: Readonly<Input["places"][number]>,
  index: number,
  rowY: number,
): WrappedTextSlot {
  return {
    ...getStockLabelSlot(
      theme,
      COORDINATION_ITEM,
      ["places", index, "label"],
      place.label,
      40,
      rowY,
      280,
      12,
      3,
    ),
    availableBounds: STOCK_TEXT_CANVAS,
  };
}

function _createPlaceRequestSlot(
  context: Readonly<CoordinationSlotContext>,
  place: Readonly<Input["places"][number]>,
  index: number,
): WrappedTextSlot {
  const cardTop = 158 + 108 * index;
  const base = getStockLabelSlot(
    context.theme,
    COORDINATION_ITEM,
    ["places", index, "requestLabel"],
    place.requestLabel,
    40,
    174 + 108 * index,
    280,
    12,
    3,
  );
  return {
    ...base,
    availableBounds: _getCardInnerRect(
      base,
      cardTop,
      context.metrics.chipRadius,
    ),
  };
}

/** Computes inner bounds for a single-line glyph centered inside a circle. */
export function getCoordinationCircleInnerBounds(
  slot: TextSlot,
  centerX: number,
  centerY: number,
  radius: number,
  strokeHalf: number,
): StockTextRectangle {
  return _getCircleInnerBounds(slot, centerX, centerY, radius, strokeHalf);
}

/** Declares place key, place name, and request-card slots for the left rail. */
export function getCoordinationPlaceSlots(
  context: Readonly<CoordinationSlotContext>,
): TextSlot[] {
  return context.input.places.flatMap((place, index) => {
    const rowY = 120 + 108 * index;
    return [
      _createPlaceKeySlot(context.theme, index, rowY),
      _createPlaceNameSlot(context.theme, place, index, rowY),
      _createPlaceRequestSlot(context, place, index),
    ];
  });
}
