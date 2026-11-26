import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  STOCK_TEXT_CANVAS,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import { makePublicCellsFromInput } from "../makePublicCellsFromInput";
import {
  MINIMUM_COUNT_CELL_SIZE,
  MINIMUM_COUNT_ITEM,
  MINIMUM_COUNT_STROKE_HALF,
  createMinimumCountNeighbor,
  getLocalCellOrigin,
  getMinimumCountNativeValueRole,
  getMinimumCountSlotDiagnostic,
  getPublicTileOrigin,
  type MinimumCountFramePose,
  type MinimumCountThemeMetrics,
} from "../MinimumCountMapSuppressionTextGeometry";
import type {
  ResolvedTypeStyle,
  ResolvedVideoTheme,
} from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../MinimumCountMapSuppression.schema";

type ReleasedSlotOptions = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  metrics: Readonly<MinimumCountThemeMetrics>;
  timeline: readonly MinimumCountFramePose[];
  staticSlots: readonly TextSlot[];
};

type SingleReleasedBuildOptions = {
  cell: ReturnType<typeof makePublicCellsFromInput>[number];
  role: ResolvedTypeStyle;
  theme: ResolvedVideoTheme;
  metrics: Readonly<MinimumCountThemeMetrics>;
  timeline: readonly MinimumCountFramePose[];
  staticSlots: readonly TextSlot[];
  hasSuppressed: boolean;
};

function _getZeroCircleBounds(
  base: Readonly<SingleLineTextSlot>,
  origin: Readonly<{ x: number; y: number }>,
): StockTextRectangle {
  const centerX = origin.x + 85;
  const centerY = origin.y + 76;
  const innerRadius = 10 - MINIMUM_COUNT_STROKE_HALF;
  const paint = getStockTextPaint(base);
  const maxDy = paint
    ? Math.max(Math.abs(centerY - paint.yMin), Math.abs(paint.yMax - centerY))
    : 0;
  const innerHalfX =
    maxDy < innerRadius
      ? Math.floor(Math.sqrt(innerRadius ** 2 - maxDy ** 2) * 64) / 64
      : 0;
  return {
    x: centerX - innerHalfX,
    y: centerY - innerRadius,
    width: Math.max(0.01, innerHalfX * 2),
    height: innerRadius * 2,
  };
}

function _getSettledBounds(
  base: Readonly<SingleLineTextSlot>,
  origin: Readonly<{ x: number; y: number }>,
  status: ReturnType<typeof makePublicCellsFromInput>[number]["status"],
  cornerRadius: number,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot: base,
    width: MINIMUM_COUNT_CELL_SIZE.width,
    height: MINIMUM_COUNT_CELL_SIZE.height,
    radius: cornerRadius,
    stroke: MINIMUM_COUNT_STROKE_HALF,
    top: origin.y,
  });
  const tileInner: StockTextRectangle = {
    x: origin.x + MINIMUM_COUNT_STROKE_HALF + inset,
    y: origin.y + MINIMUM_COUNT_STROKE_HALF,
    width: Math.max(
      0.01,
      MINIMUM_COUNT_CELL_SIZE.width - (MINIMUM_COUNT_STROKE_HALF + inset) * 2,
    ),
    height: MINIMUM_COUNT_CELL_SIZE.height - MINIMUM_COUNT_STROKE_HALF * 2,
  };
  return status === "zero"
    ? getIntersectedStockBounds(tileInner, _getZeroCircleBounds(base, origin))
    : tileInner;
}

function _getShutterObstaclesAtFrame(
  framePose: Readonly<MinimumCountFramePose>,
): StockObstacleBox[] {
  return framePose.shutterHeights.flatMap((height, index) => {
    if (height <= 0) {
      return [];
    }
    const origin = getLocalCellOrigin(index);
    return [
      {
        xMin: origin.x + 174 - MINIMUM_COUNT_STROKE_HALF,
        xMax: origin.x + 188 + MINIMUM_COUNT_STROKE_HALF,
        yMin: origin.y + 56 - MINIMUM_COUNT_STROKE_HALF,
        yMax: origin.y + 56 + height + MINIMUM_COUNT_STROKE_HALF,
      },
    ];
  });
}

function _getStaticTextObstacles(
  staticSlots: readonly TextSlot[],
  cellIndex: number,
): StockObstacleBox[] {
  const ownLocalCountId = `cells.${cellIndex}.local.count`;
  return staticSlots.flatMap((slot) => {
    if (slot.slotId === ownLocalCountId) {
      return [];
    }
    const paint = getStockTextPaint(slot);
    return paint ? [paint] : [];
  });
}

function _applyTravelPoses(
  base: Readonly<SingleLineTextSlot>,
  settled: Readonly<StockTextRectangle>,
  timeline: readonly MinimumCountFramePose[],
  cellIndex: number,
  staticObstacles: readonly StockObstacleBox[],
): StockTextRectangle {
  const paint = getStockTextPaint(base);
  const bands = paint ? [paint] : [];
  return timeline.reduce<StockTextRectangle>((current, framePose) => {
    const tokenPose = framePose.releasedTokens.find((candidate) => {
      return candidate.index === cellIndex;
    });
    if (!tokenPose || tokenPose.opacity <= 0) {
      return current;
    }
    const deltaX = tokenPose.x - base.x;
    const deltaY = tokenPose.y - base.y;
    const cleared = getBoundsClearedOfObstacles({
      bands,
      initial: {
        left: STOCK_TEXT_CANVAS.x - deltaX,
        top: STOCK_TEXT_CANVAS.y - deltaY,
        right: STOCK_TEXT_CANVAS.x + STOCK_TEXT_CANVAS.width - deltaX,
        bottom: STOCK_TEXT_CANVAS.y + STOCK_TEXT_CANVAS.height - deltaY,
      },
      obstacles: [
        ...staticObstacles,
        ..._getShutterObstaclesAtFrame(framePose),
      ].map((box) => {
        return {
          xMin: box.xMin - deltaX,
          xMax: box.xMax - deltaX,
          yMin: box.yMin - deltaY,
          yMax: box.yMax - deltaY,
        };
      }),
    });
    return getIntersectedStockBounds(current, cleared);
  }, settled);
}

function _buildReleasedBaseSlot(
  cell: ReturnType<typeof makePublicCellsFromInput>[number],
  role: ResolvedTypeStyle,
  origin: Readonly<{ x: number; y: number }>,
): SingleLineTextSlot {
  return {
    item: MINIMUM_COUNT_ITEM,
    slotId: `cells.${cell.index}.public.count`,
    fieldPath: ["cells", cell.index, "count"],
    tokenPath: "text.graphic.value",
    text: String(cell.value),
    role,
    fontSize: role.fontSize,
    x: origin.x + 85,
    y: origin.y + 78,
    width: MINIMUM_COUNT_CELL_SIZE.width,
    anchor: "middle",
    policy: "single-line",
    classicValidation: { policy: "unbounded" },
  };
}

function _getReleasedDiagnostic(
  cell: ReturnType<typeof makePublicCellsFromInput>[number],
  theme: ResolvedVideoTheme,
  hasSuppressed: boolean,
) {
  const shapeNeighbor =
    cell.status === "zero" || hasSuppressed
      ? createMinimumCountNeighbor(
          cell.status === "zero"
            ? `cells.${cell.index}.public.symbol`
            : "local.shutters",
          "sketch.shape",
        )
      : undefined;
  return getMinimumCountSlotDiagnostic({
    theme,
    boxNeighbor: createMinimumCountNeighbor(
      `cells.${cell.index}.public.frame`,
      "sketch.box",
    ),
    shapeNeighbor,
    motionKinds: hasSuppressed ? ["travel", "reveal"] : ["travel"],
    motionNeighbor: createMinimumCountNeighbor(
      `cells.${cell.index}.public.count.travel`,
      "motion.travel.easing",
    ),
  });
}

function _buildOneReleasedSlot({
  cell,
  role,
  theme,
  metrics,
  timeline,
  staticSlots,
  hasSuppressed,
}: Readonly<SingleReleasedBuildOptions>): SingleLineTextSlot {
  const origin = getPublicTileOrigin(cell.index);
  const base = _buildReleasedBaseSlot(cell, role, origin);
  const settled = _getSettledBounds(
    base,
    origin,
    cell.status,
    metrics.cellCornerRadius,
  );
  const availableBounds = _applyTravelPoses(
    base,
    settled,
    timeline,
    cell.index,
    _getStaticTextObstacles(staticSlots, cell.index),
  );
  return {
    ...base,
    availableBounds,
    ..._getReleasedDiagnostic(cell, theme, hasSuppressed),
  };
}

/**
 * Declares traveling public released count slots checked against settled tiles,
 * zero circles, shutters, and non-owning text across all visible loop poses.
 */
export function getMinimumCountReleasedSlots({
  input,
  theme,
  metrics,
  timeline,
  staticSlots,
}: Readonly<ReleasedSlotOptions>): SingleLineTextSlot[] {
  const role = getMinimumCountNativeValueRole(theme);
  const hasSuppressed = input.cells.some((cell) => {
    return cell.count !== null && cell.count > 0 && cell.count < input.minimum;
  });
  return makePublicCellsFromInput(input).flatMap((cell) => {
    return cell.value === undefined
      ? []
      : [
          _buildOneReleasedSlot({
            cell,
            role,
            theme,
            metrics,
            timeline,
            staticSlots,
            hasSuppressed,
          }),
        ];
  });
}
