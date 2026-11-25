import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  BOUNDARY_X,
  createPushdownNeighbor,
  getPushdownSlotDiagnostic,
  PREDICATE_HEIGHT,
  PREDICATE_TOP_Y,
  PUSHDOWN_ITEM,
  ROW_FIRST_Y,
  type PushdownThemeMetrics,
} from "../PredicatePushdownBoundaryTextGeometry";
import { getPushdownPredicateSlots } from "./getPushdownPredicateSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PredicatePushdownBoundary.schema";

function _buildTopCopySlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: PushdownThemeMetrics,
): WrappedTextSlot[] {
  const bounds: StockTextRectangle = {
    ...STOCK_TEXT_CANVAS,
    height: Math.max(0.01, PREDICATE_TOP_Y - metrics.predicateHalf),
  };
  const diagnostic = getPushdownSlotDiagnostic({
    theme,
    boxNeighbor: createPushdownNeighbor("predicate.card", "sketch.box"),
  });
  const specs: ReadonlyArray<
    readonly [string, string, number, number, number, 12 | 14, number]
  > = [
    ["context", input.copy.context, 48, 28, 864, 14, 1],
    ["source", input.copy.source, 48, 55, 400, 12, 3],
    ["result", input.copy.result, 564, 55, 348, 12, 3],
  ];
  return specs.map(([key, text, x, y, width, size, maxLines]) => {
    const base = getStockLabelSlot(
      theme,
      PUSHDOWN_ITEM,
      ["copy", key],
      text,
      x,
      y,
      width,
      size,
      maxLines,
    );
    return { ...base, availableBounds: bounds, ...diagnostic };
  });
}

function _buildColumnHeadingSlot(
  theme: ResolvedVideoTheme,
  key: "source" | "destination",
  text: string,
  x: number,
  availableBounds: StockTextRectangle,
): WrappedTextSlot {
  const base = getStockLabelSlot(
    theme,
    PUSHDOWN_ITEM,
    ["labels", key],
    text,
    x,
    188,
    348,
    12,
    3,
  );
  return { ...base, availableBounds };
}

function _buildColumnHeadingSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: PushdownThemeMetrics,
): WrappedTextSlot[] {
  const top = PREDICATE_TOP_Y + PREDICATE_HEIGHT + metrics.predicateHalf;
  const height = Math.max(0.01, ROW_FIRST_Y - 18 - metrics.rowHalf - top);
  const rightLeft = BOUNDARY_X + metrics.boundaryHalf;
  const diagnostic = getPushdownSlotDiagnostic({
    theme,
    boxNeighbor: createPushdownNeighbor("predicate.card", "sketch.box"),
    shapeNeighbor: createPushdownNeighbor("transfer.boundary", "sketch.shape"),
  });
  return [
    {
      ..._buildColumnHeadingSlot(theme, "source", input.labels.source, 48, {
        x: 0,
        y: top,
        width: Math.max(0.01, BOUNDARY_X - metrics.boundaryHalf),
        height,
      }),
      ...diagnostic,
    },
    {
      ..._buildColumnHeadingSlot(
        theme,
        "destination",
        input.labels.destination,
        564,
        {
          x: rightLeft,
          y: top,
          width: Math.max(0.01, STOCK_TEXT_CANVAS.width - rightLeft),
          height,
        },
      ),
      ...diagnostic,
    },
  ];
}

/**
 * Declares top copy, column headings, predicate badge, and condition slots for
 * `getPredicatePushdownTextSlots`.
 */
export function getPushdownHeaderAndPredicateSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: PushdownThemeMetrics,
): WrappedTextSlot[] {
  return [
    ..._buildTopCopySlots(input, theme, metrics),
    ..._buildColumnHeadingSlots(input, theme, metrics),
    ...getPushdownPredicateSlots(input, theme, metrics),
  ];
}
