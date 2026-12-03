import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import {
  CELL_NORMALIZATION_ITEM,
  CELL_UNIT_HALF_STROKE,
  createCellNeighbor,
  getCellSlotDiagnostic,
  getCellSlotVerticalBands,
  type CellThemeMetrics,
} from "../CellNormalizationTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../CellNormalization.schema";

const ROW_ZERO_TOP_EDGE = 142 - CELL_UNIT_HALF_STROKE;
const RAIL_TOP_Y = 132;
const SIDE_RAIL_X = 496;

function _getHeadingBounds(
  slot: WrappedTextSlot,
  isInline: boolean,
  metrics: CellThemeMetrics,
  lane: "title" | "primary" | "comparison",
): StockTextRectangle {
  const bands = getCellSlotVerticalBands(slot);
  const railLeft = SIDE_RAIL_X - metrics.railHalf;
  const railRight = SIDE_RAIL_X + metrics.railHalf;
  const hitsInlineRail =
    isInline &&
    bands.some((band) => {
      return band.xMax > 64 && band.xMin < 896;
    });
  const hitsSideRailX =
    !isInline &&
    bands.some((band) => {
      return band.xMax > railLeft && band.xMin < railRight;
    });
  const hitsSideRailY =
    !isInline &&
    bands.some((band) => {
      return band.yMax > RAIL_TOP_Y;
    });
  const left =
    lane === "comparison" && hitsSideRailY
      ? Math.max(STOCK_TEXT_CANVAS.x, railRight)
      : STOCK_TEXT_CANVAS.x;
  const right =
    lane === "primary" && hitsSideRailY
      ? Math.min(STOCK_TEXT_CANVAS.width, railLeft)
      : STOCK_TEXT_CANVAS.width;
  const bottom = hitsInlineRail
    ? Math.min(ROW_ZERO_TOP_EDGE, RAIL_TOP_Y - metrics.railHalf)
    : hitsSideRailX
      ? Math.min(ROW_ZERO_TOP_EDGE, RAIL_TOP_Y)
      : ROW_ZERO_TOP_EDGE;
  return {
    x: left,
    y: STOCK_TEXT_CANVAS.y,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, bottom - STOCK_TEXT_CANVAS.y),
  };
}

function _buildHeadingRelations(hasComparison: boolean): StockTextNeighbors[] {
  const belowTitle = [
    "headings.primary.original",
    "headings.primary.result",
    ...(hasComparison ? ["headings.comparison"] : []),
  ];
  return [
    { slotId: "title", below: belowTitle },
    {
      slotId: "headings.primary.original",
      above: ["title"],
      right: hasComparison ? ["headings.comparison"] : undefined,
    },
    {
      slotId: "headings.primary.result",
      above: ["title"],
      right: hasComparison ? ["headings.comparison"] : undefined,
    },
    ...(hasComparison
      ? [
          {
            slotId: "headings.comparison",
            above: ["title"],
            left: ["headings.primary.original", "headings.primary.result"],
          },
        ]
      : []),
  ];
}

function _createTitleSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  isInline: boolean,
  metrics: CellThemeMetrics,
): WrappedTextSlot {
  const base = getStockLabelSlot(
    theme,
    CELL_NORMALIZATION_ITEM,
    ["title"],
    input.title,
    64,
    54,
    830,
    24,
    2,
  );
  const diagnostic = getCellSlotDiagnostic({
    theme,
    shapeNeighbor: createCellNeighbor("originalRail", "sketch.shape"),
  });
  return {
    ...base,
    availableBounds: _getHeadingBounds(base, isInline, metrics, "title"),
    ...diagnostic,
  };
}

function _createLaneHeadingSlot(
  theme: ResolvedVideoTheme,
  slotId: string,
  fieldKey: "original" | "result" | "change",
  text: string,
  x: number,
  isInline: boolean,
  metrics: CellThemeMetrics,
  lane: "primary" | "comparison",
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      CELL_NORMALIZATION_ITEM,
      ["columnLabels", fieldKey],
      text,
      x,
      122,
      352,
      14,
      1,
    ),
    slotId,
  };
  const diagnostic = getCellSlotDiagnostic({
    theme,
    boxNeighbor: createCellNeighbor("rows.0.frame", "sketch.box"),
    shapeNeighbor: createCellNeighbor("originalRail", "sketch.shape"),
  });
  return {
    ...base,
    availableBounds: _getHeadingBounds(base, isInline, metrics, lane),
    ...diagnostic,
  };
}

function _buildComparisonHeadingSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  isInline: boolean,
  metrics: CellThemeMetrics,
): WrappedTextSlot[] {
  if (isInline && !input.showEditLabels) {
    return [];
  }
  return [
    _createLaneHeadingSlot(
      theme,
      "headings.comparison",
      isInline ? "change" : "original",
      isInline ? input.columnLabels.change : input.columnLabels.original,
      514,
      isInline,
      metrics,
      "comparison",
    ),
  ];
}

/**
 * Declares title, primary lane headings, and conditional comparison heading
 * slots for `getCellNormalizationTextSlots`.
 */
export function getCellHeadingSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: CellThemeMetrics,
): TextSlot[] {
  const isInline = input.comparison === "inline-ghost";
  const comparisonSlots = _buildComparisonHeadingSlots(
    input,
    theme,
    isInline,
    metrics,
  );
  const slots: WrappedTextSlot[] = [
    _createTitleSlot(input, theme, isInline, metrics),
    _createLaneHeadingSlot(
      theme,
      "headings.primary.original",
      "original",
      input.columnLabels.original,
      88,
      isInline,
      metrics,
      "primary",
    ),
    _createLaneHeadingSlot(
      theme,
      "headings.primary.result",
      "result",
      input.columnLabels.result,
      88,
      isInline,
      metrics,
      "primary",
    ),
    ...comparisonSlots,
  ];
  return [
    ...withStockTextClearance(
      slots,
      _buildHeadingRelations(comparisonSlots.length > 0),
    ),
  ];
}
