import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import { makePublicCellsFromInput } from "../makePublicCellsFromInput";
import {
  MINIMUM_COUNT_CELL_SIZE,
  MINIMUM_COUNT_STROKE_HALF,
  createMinimumCountNeighbor,
  getLocalCellOrigin,
  getMinimumCountSlotDiagnostic,
  getPublicTileOrigin,
  type MinimumCountFramePose,
  type MinimumCountObstacle,
  type MinimumCountPoint,
  type MinimumCountSlotDiagnostic,
  type MinimumCountThemeMetrics,
} from "../MinimumCountMapSuppressionTextGeometry";
import {
  clearMinimumCountObstacleBands,
  doesMinimumCountCategoryContribute,
} from "./clearMinimumCountObstacleBands";
import {
  getMinimumCountOuterObstacles,
  getPublicSymbolObstacles,
} from "./getMinimumCountObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../MinimumCountMapSuppression.schema";

type ClearStaticSlotsOptions = Readonly<{
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  metrics: Readonly<MinimumCountThemeMetrics>;
  timeline: readonly MinimumCountFramePose[];
  slots: readonly TextSlot[];
}>;

type OuterDiagOptions = Readonly<{
  slot: TextSlot;
  theme: ResolvedVideoTheme;
  baseRect: StockTextRectangle;
  allRect: StockTextRectangle;
  bands: ReturnType<typeof getStockSlotLineBounds>;
  obstacles: readonly MinimumCountObstacle[];
}>;

function _createInnerCellRect(
  slot: Readonly<WrappedTextSlot>,
  origin: MinimumCountPoint,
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

function _matchesOuterKind(
  options: OuterDiagOptions,
  kind: "box" | "shape",
): boolean {
  return doesMinimumCountCategoryContribute(
    options.baseRect,
    options.allRect,
    clearMinimumCountObstacleBands(
      options.bands,
      options.baseRect,
      options.obstacles.filter((item) => {
        return item.kind === kind;
      }),
    ),
  );
}

function _matchesOuterMotion(
  options: OuterDiagOptions,
  motion: "travel" | "reveal",
): boolean {
  return doesMinimumCountCategoryContribute(
    options.baseRect,
    options.allRect,
    clearMinimumCountObstacleBands(
      options.bands,
      options.baseRect,
      options.obstacles.filter((item) => {
        return item.motion === motion;
      }),
    ),
  );
}

function _getOuterDiagnostic(
  options: OuterDiagOptions,
): MinimumCountSlotDiagnostic | undefined {
  const { slot, theme } = options;
  if (slot.unsupportedGeometry || slot.text.trim().length === 0) {
    return undefined;
  }
  const hasBox =
    theme.semantic.sketch.box.roughness > 0 &&
    _matchesOuterKind(options, "box");
  const hasShape =
    theme.semantic.sketch.shape.roughness > 0 &&
    _matchesOuterKind(options, "shape");
  const hasReveal = _matchesOuterMotion(options, "reveal");
  return getMinimumCountSlotDiagnostic({
    theme,
    boxNeighbor: hasBox
      ? createMinimumCountNeighbor(slot.slotId, "sketch.box")
      : undefined,
    shapeNeighbor: hasShape
      ? createMinimumCountNeighbor(slot.slotId, "sketch.shape")
      : undefined,
    motionKinds: hasReveal ? ["reveal"] : [],
    motionNeighbor: hasReveal
      ? createMinimumCountNeighbor("shutters.reveal", "motion.reveal.easing")
      : undefined,
  });
}

function _clearOneLocalSlot(
  slot: Readonly<WrappedTextSlot>,
  index: number,
  options: ClearStaticSlotsOptions,
): WrappedTextSlot {
  const inner = _createInnerCellRect(
    slot,
    getLocalCellOrigin(index),
    options.metrics.cellCornerRadius,
  );
  const hasText = slot.text.trim().length > 0;
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(
      slot.availableBounds ?? STOCK_TEXT_CANVAS,
      inner,
    ),
    ...(hasText
      ? getMinimumCountSlotDiagnostic({
          theme: options.theme,
          boxNeighbor: createMinimumCountNeighbor(
            `cells.${index}.local.frame`,
            "sketch.box",
          ),
        })
      : undefined),
  };
}

function _getPublicLabelDiagnostic(
  cellIndex: number,
  hasShape: boolean,
  theme: ResolvedVideoTheme,
): MinimumCountSlotDiagnostic | undefined {
  return getMinimumCountSlotDiagnostic({
    theme,
    boxNeighbor: createMinimumCountNeighbor(
      `cells.${cellIndex}.public.frame`,
      "sketch.box",
    ),
    shapeNeighbor: hasShape
      ? createMinimumCountNeighbor(
          `cells.${cellIndex}.public.symbol`,
          "sketch.shape",
        )
      : undefined,
  });
}

function _clearOnePublicLabelSlot(
  slot: Readonly<WrappedTextSlot>,
  cellIndex: number,
  options: ClearStaticSlotsOptions,
): WrappedTextSlot {
  const cell = makePublicCellsFromInput(options.input)[cellIndex];
  const origin = getPublicTileOrigin(cellIndex);
  const tileBase = getIntersectedStockBounds(
    slot.availableBounds ?? STOCK_TEXT_CANVAS,
    _createInnerCellRect(slot, origin, options.metrics.cellCornerRadius),
  );
  const symbols = cell
    ? getPublicSymbolObstacles(
        cell.status,
        origin,
        options.metrics.emphasisStrokeHalf,
      )
    : [];
  const allRect = clearMinimumCountObstacleBands(
    getStockSlotLineBounds(slot),
    tileBase,
    symbols,
  );
  const hasText = slot.text.trim().length > 0;
  const hasShape =
    hasText &&
    options.theme.semantic.sketch.shape.roughness > 0 &&
    doesMinimumCountCategoryContribute(tileBase, allRect, allRect);
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(allRect, allRect),
    ...(hasText
      ? _getPublicLabelDiagnostic(cellIndex, hasShape, options.theme)
      : undefined),
  };
}

function _clearOneStaticSlot(
  slot: TextSlot,
  options: ClearStaticSlotsOptions,
  outerObstacles: readonly MinimumCountObstacle[],
): TextSlot {
  const localMatch = slot.slotId.match(/^cells\.(\d+)\.local\.(label|count)$/);
  if (localMatch && slot.policy !== "single-line") {
    return _clearOneLocalSlot(slot, Number(localMatch[1]), options);
  }
  const publicMatch = slot.slotId.match(/^cells\.(\d+)\.public\.label$/);
  if (publicMatch && slot.policy !== "single-line") {
    return _clearOnePublicLabelSlot(slot, Number(publicMatch[1]), options);
  }
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const paint =
    slot.policy === "single-line" ? getStockTextPaint(slot) : undefined;
  const bands =
    slot.policy === "single-line"
      ? paint
        ? [paint]
        : []
      : getStockSlotLineBounds(slot);
  const allRect = clearMinimumCountObstacleBands(
    bands,
    baseRect,
    outerObstacles,
  );
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(allRect, allRect),
    ..._getOuterDiagnostic({
      slot,
      theme: options.theme,
      baseRect,
      allRect,
      bands,
      obstacles: outerObstacles,
    }),
  };
}

/**
 * Clears post-text-clearance static slots against cell frames, public symbols,
 * local sheet bounds, and shutters with differential sketch attribution.
 */
export function clearMinimumCountStaticSlots(
  options: ClearStaticSlotsOptions,
): TextSlot[] {
  const outerObstacles = getMinimumCountOuterObstacles(
    options.input,
    options.timeline,
  );
  return options.slots.map((slot) => {
    return _clearOneStaticSlot(slot, options, outerObstacles);
  });
}
