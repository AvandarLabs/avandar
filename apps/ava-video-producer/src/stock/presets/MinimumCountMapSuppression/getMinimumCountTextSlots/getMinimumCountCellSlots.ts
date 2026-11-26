import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import { makePublicCellsFromInput } from "../makePublicCellsFromInput";
import {
  MINIMUM_COUNT_CELL_SIZE,
  MINIMUM_COUNT_ITEM,
  MINIMUM_COUNT_STROKE_HALF,
  createMinimumCountNeighbor,
  getLocalCellOrigin,
  getMinimumCountSlotDiagnostic,
  getPublicSymbolObstacle,
  getPublicTileOrigin,
  type MinimumCountThemeMetrics,
} from "../MinimumCountMapSuppressionTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../MinimumCountMapSuppression.schema";

function _getInnerCellRect(
  slot: Readonly<WrappedTextSlot>,
  origin: Readonly<{ x: number; y: number }>,
  cornerRadius: number,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: MINIMUM_COUNT_CELL_SIZE.width,
    height: MINIMUM_COUNT_CELL_SIZE.height,
    radius: cornerRadius,
    stroke: MINIMUM_COUNT_STROKE_HALF,
    top: origin.y,
  });
  return {
    x: origin.x + MINIMUM_COUNT_STROKE_HALF + inset,
    y: origin.y + MINIMUM_COUNT_STROKE_HALF,
    width: Math.max(
      0.01,
      MINIMUM_COUNT_CELL_SIZE.width - (MINIMUM_COUNT_STROKE_HALF + inset) * 2,
    ),
    height: MINIMUM_COUNT_CELL_SIZE.height - MINIMUM_COUNT_STROKE_HALF * 2,
  };
}

function _buildLocalCountSlot(
  theme: ResolvedVideoTheme,
  index: number,
  count: number,
  origin: Readonly<{ x: number; y: number }>,
  cornerRadius: number,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    item: MINIMUM_COUNT_ITEM,
    slotId: `cells.${index}.local.count`,
    fieldPath: ["cells", index, "count"],
    tokenPath: "text.graphic.data",
    text: String(count),
    role: theme.semantic.text.graphic.data,
    x: origin.x + 85,
    y: origin.y + 78,
    width: 80,
    fontSize: 20,
    maxLines: 1,
    anchor: "middle",
    normalizeWhitespace: false,
    breakLongWords: false,
  };
  return {
    ...base,
    availableBounds: _getInnerCellRect(base, origin, cornerRadius),
    ...getMinimumCountSlotDiagnostic({
      theme,
      boxNeighbor: createMinimumCountNeighbor(
        `cells.${index}.local.frame`,
        "sketch.box",
      ),
    }),
  };
}

function _buildLocalLabelSlot(
  cell: Input["cells"][number],
  index: number,
  origin: Readonly<{ x: number; y: number }>,
  theme: ResolvedVideoTheme,
  cornerRadius: number,
): WrappedTextSlot {
  const labelBase: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      MINIMUM_COUNT_ITEM,
      ["cells", index, "label"],
      cell.label,
      origin.x + 12,
      origin.y + 20,
      146,
      12,
      3,
    ),
    slotId: `cells.${index}.local.label`,
  };
  return {
    ...labelBase,
    availableBounds: _getInnerCellRect(labelBase, origin, cornerRadius),
    ...getMinimumCountSlotDiagnostic({
      theme,
      boxNeighbor: createMinimumCountNeighbor(
        `cells.${index}.local.frame`,
        "sketch.box",
      ),
    }),
  };
}

function _buildLocalCellSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: Readonly<MinimumCountThemeMetrics>,
): WrappedTextSlot[] {
  return input.cells.flatMap((cell, index) => {
    const origin = getLocalCellOrigin(index);
    const labelSlot = _buildLocalLabelSlot(
      cell,
      index,
      origin,
      theme,
      metrics.cellCornerRadius,
    );
    if (!input.showLocalCounts || cell.count === null) {
      return [labelSlot];
    }
    return [
      labelSlot,
      _buildLocalCountSlot(
        theme,
        index,
        cell.count,
        origin,
        metrics.cellCornerRadius,
      ),
    ];
  });
}

function _getPublicTileBounds(
  base: Readonly<WrappedTextSlot>,
  origin: Readonly<{ x: number; y: number }>,
  cornerRadius: number,
  symbolObstacle: ReturnType<typeof getPublicSymbolObstacle>,
): StockTextRectangle {
  const inner = _getInnerCellRect(base, origin, cornerRadius);
  if (!symbolObstacle) {
    return inner;
  }
  return getBoundsClearedOfObstacles({
    bands: getStockSlotLineBounds(base),
    initial: {
      left: inner.x,
      top: inner.y,
      right: inner.x + inner.width,
      bottom: inner.y + inner.height,
    },
    obstacles: [symbolObstacle],
  });
}

function _getPublicTileDiagnostic(
  cellIndex: number,
  theme: ResolvedVideoTheme,
  hasSymbolObstacle: boolean,
) {
  return getMinimumCountSlotDiagnostic({
    theme,
    boxNeighbor: createMinimumCountNeighbor(
      `cells.${cellIndex}.public.frame`,
      "sketch.box",
    ),
    shapeNeighbor: hasSymbolObstacle
      ? createMinimumCountNeighbor(
          `cells.${cellIndex}.public.symbol`,
          "sketch.shape",
        )
      : undefined,
  });
}

function _buildOnePublicTileLabelSlot(
  cell: ReturnType<typeof makePublicCellsFromInput>[number],
  theme: ResolvedVideoTheme,
  metrics: Readonly<MinimumCountThemeMetrics>,
): WrappedTextSlot {
  const origin = getPublicTileOrigin(cell.index);
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      MINIMUM_COUNT_ITEM,
      ["cells", cell.index, "label"],
      cell.label,
      origin.x + 12,
      origin.y + 20,
      146,
      12,
      3,
    ),
    slotId: `cells.${cell.index}.public.label`,
  };
  const symbolObstacle = getPublicSymbolObstacle(
    cell.status,
    origin,
    metrics.emphasisStrokeHalf,
  );
  return {
    ...base,
    availableBounds: _getPublicTileBounds(
      base,
      origin,
      metrics.cellCornerRadius,
      symbolObstacle,
    ),
    ..._getPublicTileDiagnostic(cell.index, theme, symbolObstacle !== null),
  };
}

/**
 * Declares local aggregate cell labels/counts and public release tile labels
 * for `getMinimumCountTextSlots`.
 */
export function getMinimumCountCellSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: Readonly<MinimumCountThemeMetrics>,
): WrappedTextSlot[] {
  return [
    ..._buildLocalCellSlots(input, theme, metrics),
    ...makePublicCellsFromInput(input).map((cell) => {
      return _buildOnePublicTileLabelSlot(cell, theme, metrics);
    }),
  ];
}
