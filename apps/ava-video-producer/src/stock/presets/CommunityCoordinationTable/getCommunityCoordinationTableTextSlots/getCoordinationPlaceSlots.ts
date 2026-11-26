import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  getStockRawSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  COORDINATION_ITEM,
  COORDINATION_UNIT_HALF_STROKE,
  createCoordinationNeighbor,
  getCoordinationSlotDiagnostic,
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
import type { StockBoundsEdges } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../CommunityCoordinationTable.schema";
import type { CoordinationObstacleSet } from "./getCoordinationObstacles";

/** Shared context for building coordination slot groups. */
export type CoordinationSlotContext = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  metrics: Readonly<CoordinationThemeMetrics>;
  timeline: readonly CoordinationFramePose[];
  obstacles: Readonly<CoordinationObstacleSet>;
};

const CANVAS_EDGES: StockBoundsEdges = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height,
};

/** Computes inner bounds for a single-line glyph centered inside a circle. */
export function getCoordinationCircleInnerBounds(
  slot: TextSlot,
  cx: number,
  cy: number,
  radius: number,
  strokeHalf: number,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: radius * 2,
    height: radius * 2,
    radius,
    stroke: strokeHalf,
    top: cy - radius,
  });
  const totalInset = strokeHalf + inset;
  return {
    x: cx - radius + totalInset,
    y: cy - radius + strokeHalf,
    width: Math.max(0.01, radius * 2 - totalInset * 2),
    height: Math.max(0.01, radius * 2 - strokeHalf * 2),
  };
}

function _buildPlaceKeySlot(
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
  const bounds = getCoordinationCircleInnerBounds(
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
    ...getCoordinationSlotDiagnostic({
      theme,
      shapeNeighbor: createCoordinationNeighbor(
        `places.${index}.circle`,
        "sketch.shape",
      ),
    }),
  };
}

function _buildPlaceNameSlot(
  context: Readonly<CoordinationSlotContext>,
  place: Readonly<Input["places"][number]>,
  index: number,
  rowY: number,
): WrappedTextSlot {
  const { theme, obstacles } = context;
  const base = getStockLabelSlot(
    theme,
    COORDINATION_ITEM,
    ["places", index, "label"],
    place.label,
    40,
    rowY,
    280,
    12,
    3,
  );
  return {
    ...base,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(base),
      initial: CANVAS_EDGES,
      obstacles: [
        obstacles.tableSurface,
        ...obstacles.placeCircles,
        ...obstacles.placeCards,
        ...obstacles.placeConnectors,
        ...obstacles.openPlaceCircles,
      ],
    }),
    ...getCoordinationSlotDiagnostic({
      theme,
      boxNeighbor: createCoordinationNeighbor(
        `places.${index}.card`,
        "sketch.box",
      ),
      shapeNeighbor: createCoordinationNeighbor(
        `places.${index}.connector`,
        "sketch.shape",
      ),
    }),
  };
}

function _getCardInnerEdges(
  base: WrappedTextSlot,
  cardTop: number,
  chipRadius: number,
): StockBoundsEdges {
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
    left: 36 + totalInset,
    top: cardTop + unit,
    right: 320 - totalInset,
    bottom: cardTop + 54 - unit,
  };
}

function _buildPlaceRequestSlot(
  context: Readonly<CoordinationSlotContext>,
  place: Readonly<Input["places"][number]>,
  index: number,
): WrappedTextSlot {
  const { theme, metrics, obstacles } = context;
  const cardTop = 158 + 108 * index;
  const base = getStockLabelSlot(
    theme,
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
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(base),
      initial: _getCardInnerEdges(base, cardTop, metrics.chipRadius),
      obstacles: obstacles.placeConnectors,
    }),
    ...getCoordinationSlotDiagnostic({
      theme,
      boxNeighbor: createCoordinationNeighbor(
        `places.${index}.card`,
        "sketch.box",
      ),
      shapeNeighbor: createCoordinationNeighbor(
        `places.${index}.connector`,
        "sketch.shape",
      ),
    }),
  };
}

/** Declares place key, place name, and request-card slots for the left rail. */
export function getCoordinationPlaceSlots(
  context: Readonly<CoordinationSlotContext>,
): TextSlot[] {
  return context.input.places.flatMap((place, index) => {
    const rowY = 120 + 108 * index;
    return [
      _buildPlaceKeySlot(context.theme, index, rowY),
      _buildPlaceNameSlot(context, place, index, rowY),
      _buildPlaceRequestSlot(context, place, index),
    ];
  });
}
