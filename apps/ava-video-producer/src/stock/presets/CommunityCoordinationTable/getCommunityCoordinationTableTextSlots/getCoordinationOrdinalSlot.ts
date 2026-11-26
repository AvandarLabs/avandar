import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockRawSlot,
  getStockTextPaint,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  COORDINATION_ITEM,
  createCoordinationNeighbor,
  getCoordinationSlotDiagnostic,
  type CoordinationMarkerPoint,
  type CoordinationThemeMetrics,
} from "../CommunityCoordinationTableTextGeometry";
import { getCoordinationTeamMarkerOuterBox } from "./getCoordinationObstacles";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  StockBoundsEdges,
  StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../CommunityCoordinationTable.schema";
import type { CoordinationSlotContext } from "./getCoordinationPlaceSlots";

function _rectToEdges(rect: Readonly<StockTextRectangle>): StockBoundsEdges {
  return {
    left: rect.x,
    top: rect.y,
    right: rect.x + rect.width,
    bottom: rect.y + rect.height,
  };
}

function _shiftBox(
  box: Readonly<StockObstacleBox>,
  deltaX: number,
  deltaY: number,
): StockObstacleBox {
  return {
    xMin: box.xMin - deltaX,
    xMax: box.xMax - deltaX,
    yMin: box.yMin - deltaY,
    yMax: box.yMax - deltaY,
  };
}

function _getMarkerInnerBounds(
  slot: SingleLineTextSlot,
  markerStyle: Input["markerStyle"],
  settled: Readonly<CoordinationMarkerPoint>,
  metrics: Readonly<CoordinationThemeMetrics>,
): StockTextRectangle {
  if (markerStyle === "flags") {
    const stroke = metrics.defaultHalf;
    return {
      x: settled.x - 6 + stroke,
      y: settled.y - 9 + stroke,
      width: Math.max(0.01, 13 - stroke * 2),
      height: Math.max(0.01, 16 - stroke * 2),
    };
  }
  const totalInset =
    metrics.defaultHalf +
    getRoundedRectInsetFromTextSlot({
      slot,
      width: 14,
      height: 18,
      radius: metrics.chipRadius,
      stroke: metrics.defaultHalf,
      top: settled.y - 9,
    });
  return {
    x: settled.x - 7 + totalInset,
    y: settled.y - 9 + metrics.defaultHalf,
    width: Math.max(0.01, 14 - totalInset * 2),
    height: Math.max(0.01, 18 - metrics.defaultHalf * 2),
  };
}

function _clearOrdinalAcrossPoses(
  context: Readonly<CoordinationSlotContext>,
  index: number,
  settled: Readonly<CoordinationMarkerPoint>,
  inner: Readonly<StockTextRectangle>,
  bands: readonly StockObstacleBox[],
): StockTextRectangle {
  const { input, metrics, timeline } = context;
  return timeline.reduce<StockTextRectangle>((current, pose) => {
    const own = pose.markers[index];
    const deltaX = own.x - settled.x;
    const deltaY = own.y - settled.y;
    const canvasRect: StockTextRectangle = {
      x: STOCK_TEXT_CANVAS.x - deltaX,
      y: STOCK_TEXT_CANVAS.y - deltaY,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    };
    const foreground = pose.markers.slice(index + 1).map((later) => {
      return _shiftBox(
        getCoordinationTeamMarkerOuterBox(
          input.markerStyle,
          later,
          metrics.defaultHalf,
        ),
        deltaX,
        deltaY,
      );
    });
    const poseCleared = getBoundsClearedOfObstacles({
      bands,
      initial: _rectToEdges(getIntersectedStockBounds(inner, canvasRect)),
      obstacles: foreground,
    });
    return getIntersectedStockBounds(current, poseCleared);
  }, inner);
}

function _getOrdinalDiagnostic(
  context: Readonly<CoordinationSlotContext>,
  index: number,
) {
  const { input, theme } = context;
  const isWood = input.markerStyle === "wooden-pieces";
  return getCoordinationSlotDiagnostic({
    theme,
    boxNeighbor: isWood
      ? createCoordinationNeighbor(`teams.${index}.marker`, "sketch.box")
      : undefined,
    shapeNeighbor: isWood
      ? undefined
      : createCoordinationNeighbor(`teams.${index}.marker`, "sketch.shape"),
    motionNeighbor: createCoordinationNeighbor(
      `teams.${index}.marker`,
      "motion.travel.easing",
    ),
  });
}

/** Declares one map team ordinal slot with per-pose foreground clearance. */
export function getCoordinationOrdinalSlot(
  context: Readonly<CoordinationSlotContext>,
  index: number,
): SingleLineTextSlot {
  const { input, theme, metrics, timeline } = context;
  const settled = timeline[timeline.length - 1].markers[index];
  const base = getStockRawSlot(theme, {
    item: COORDINATION_ITEM,
    slotId: `teams.${index}.ordinal`,
    fieldPath: ["teams", index],
    text: String(index + 1),
    x: settled.x,
    y: settled.y + 3,
    width: 14,
    anchor: "middle",
    nativeAttributes: true,
  });
  const inner = _getMarkerInnerBounds(
    base,
    input.markerStyle,
    settled,
    metrics,
  );
  const paint = getStockTextPaint(base);
  const cleared = _clearOrdinalAcrossPoses(
    context,
    index,
    settled,
    inner,
    paint ? [paint] : [],
  );
  return {
    ...base,
    width: cleared.width,
    availableBounds: cleared,
    ..._getOrdinalDiagnostic(context, index),
  };
}
