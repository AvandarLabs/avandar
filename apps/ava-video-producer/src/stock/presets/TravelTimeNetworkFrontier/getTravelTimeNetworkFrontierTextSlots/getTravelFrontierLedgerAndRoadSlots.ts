import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockRawSlot,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import { getTravelCostsFromInput } from "../getTravelCostsFromInput";
import {
  TRAVEL_FRONTIER_ITEM,
  createTravelFrontierNeighbor,
  getTravelFrontierNativeSecondaryRole,
  getTravelFrontierSlotDiagnostic,
  type TravelFrontierThemeMetrics,
} from "../TravelTimeNetworkFrontierTextGeometry";
import { getTravelFrontierLaterMarkerObstacles } from "./getTravelFrontierObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../TravelTimeNetworkFrontier.schema";

type CostedNode = ReturnType<typeof getTravelCostsFromInput>[number];

type LedgerRowContext = {
  theme: ResolvedVideoTheme;
  showCosts: boolean;
  mapObstacles: readonly StockObstacleBox[];
};

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _getSingleLineBands(slot: SingleLineTextSlot) {
  const paint = getStockTextPaint(slot);
  return paint
    ? [
        {
          xMin: paint.xMin,
          xMax: paint.xMax,
          yMin: paint.yMin,
          yMax: paint.yMax,
        },
      ]
    : [];
}

function _clearSingleLine(
  baseSlot: SingleLineTextSlot,
  obstacles: readonly StockObstacleBox[],
): SingleLineTextSlot {
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: _getSingleLineBands(baseSlot),
      initial: CANVAS_EDGES,
      obstacles,
    }),
  };
}

function _buildMarkerSlot(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: Readonly<TravelFrontierThemeMetrics>,
  node: Readonly<Input["nodes"][number]>,
  index: number,
): SingleLineTextSlot {
  const cx = 48 + node.x * 4;
  const cy = 150 + node.y * 3.4;
  const baseSlot = getStockRawSlot(theme, {
    item: TRAVEL_FRONTIER_ITEM,
    slotId: `nodes.${index}.marker`,
    fieldPath: ["nodes", index, "id"],
    text: String(index + 1),
    x: cx,
    y: cy + 4,
    width: 20,
    anchor: "middle",
    roleName: "data",
  });
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 20,
    height: 20,
    radius: 10,
    stroke: metrics.defaultHalf,
    top: cy - 10,
  });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: _getSingleLineBands(baseSlot),
      initial: {
        left: cx - 10 + metrics.defaultHalf + inset,
        top: cy - 10 + metrics.defaultHalf,
        right: cx + 10 - metrics.defaultHalf - inset,
        bottom: cy + 10 - metrics.defaultHalf,
      },
      obstacles: getTravelFrontierLaterMarkerObstacles(input, index, metrics),
    }),
    ...getTravelFrontierSlotDiagnostic({
      theme,
      shapeNeighbor: createTravelFrontierNeighbor(
        `nodes.${index}.circle`,
        "sketch.shape",
      ),
      motionKinds: ["entrance", "travel"],
      motionNeighbor: createTravelFrontierNeighbor(
        "frontier.motion",
        "motion.travel.easing",
      ),
    }),
  };
}

function _buildLedgerCostSlot(
  theme: ResolvedVideoTheme,
  node: Readonly<CostedNode>,
  index: number,
  mapObstacles: readonly StockObstacleBox[],
): SingleLineTextSlot {
  const secondaryRole = getTravelFrontierNativeSecondaryRole(theme);
  return _clearSingleLine(
    {
      item: TRAVEL_FRONTIER_ITEM,
      slotId: `nodes.${index}.cost`,
      fieldPath: ["nodes", index, "id"],
      tokenPath: "text.graphic.secondary",
      text: String(node.cost),
      role: secondaryRole,
      fontSize: secondaryRole.fontSize,
      x: 890,
      y: 156 + index * 54,
      width: 890,
      anchor: "end",
      policy: "single-line",
      classicValidation: { policy: "unbounded" },
      availableBounds: STOCK_TEXT_CANVAS,
    },
    mapObstacles,
  );
}

function _buildLedgerRowSlots(
  context: Readonly<LedgerRowContext>,
  node: Readonly<CostedNode>,
  index: number,
): TextSlot[] {
  const { theme, showCosts, mapObstacles } = context;
  const y = 156 + index * 54;
  const valueRole = theme.semantic.text.graphic.value;
  const indexSlot = _clearSingleLine(
    {
      item: TRAVEL_FRONTIER_ITEM,
      slotId: `nodes.${index}.index`,
      fieldPath: ["nodes", index, "id"],
      tokenPath: "text.graphic.value",
      text: `${index + 1}·`,
      role: valueRole,
      fontSize: valueRole.fontSize,
      x: 540,
      y,
      width: STOCK_TEXT_CANVAS.width - 540,
      anchor: "start",
      policy: "single-line",
      classicValidation: { policy: "unbounded" },
      availableBounds: STOCK_TEXT_CANVAS,
    },
    mapObstacles,
  );
  const labelBase = getStockLabelSlot(
    theme,
    TRAVEL_FRONTIER_ITEM,
    ["nodes", index, "label"],
    node.label,
    575,
    y,
    210,
    14,
    3,
  );
  const labelSlot: WrappedTextSlot = {
    ...labelBase,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(labelBase),
      initial: CANVAS_EDGES,
      obstacles: mapObstacles,
    }),
  };
  return showCosts
    ? [
        indexSlot,
        labelSlot,
        _buildLedgerCostSlot(theme, node, index, mapObstacles),
      ]
    : [indexSlot, labelSlot];
}

function _buildRoadCostSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  mapObstacles: readonly StockObstacleBox[],
): TextSlot[] {
  const roadDiagnostic = getTravelFrontierSlotDiagnostic({
    theme,
    motionKinds: ["reveal"],
    motionNeighbor: createTravelFrontierNeighbor(
      "roads.reveal",
      "motion.reveal.easing",
    ),
  });
  return input.roads.flatMap((road, index) => {
    const col = index % 4;
    const y = 532 + Math.floor(index / 4) * 32;
    const idBase = getStockLabelSlot(
      theme,
      TRAVEL_FRONTIER_ITEM,
      ["roads", index, "id"],
      road.id,
      40 + col * 220,
      y,
      155,
      12,
      2,
    );
    const minutesBase = getStockRawSlot(theme, {
      item: TRAVEL_FRONTIER_ITEM,
      slotId: `roads.${index}.minutes`,
      fieldPath: ["roads", index, "minutes"],
      text: String(road.minutes),
      x: 238 + col * 220,
      y,
      width: 238 + col * 220,
      anchor: "end",
      roleName: "data",
    });
    return [
      {
        ...idBase,
        availableBounds: getBoundsClearedOfObstacles({
          bands: getStockSlotLineBounds(idBase),
          initial: CANVAS_EDGES,
          obstacles: mapObstacles,
        }),
        ...roadDiagnostic,
      },
      { ..._clearSingleLine(minutesBase, mapObstacles), ...roadDiagnostic },
    ];
  });
}

/**
 * Declares destination map markers, ledger rows, and optional road cost slots
 * for `travel-time-network-frontier`.
 */
export function getTravelFrontierLedgerAndRoadSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  metrics: Readonly<TravelFrontierThemeMetrics>,
  mapObstacles: readonly StockObstacleBox[],
): TextSlot[] {
  const rowContext: LedgerRowContext = {
    theme,
    showCosts: input.showCosts,
    mapObstacles,
  };
  const nodeSlots = getTravelCostsFromInput(input).flatMap((node, index) => {
    return [
      _buildMarkerSlot(input, theme, metrics, node, index),
      ..._buildLedgerRowSlots(rowContext, node, index),
    ];
  });
  return input.showCosts
    ? [...nodeSlots, ..._buildRoadCostSlots(input, theme, mapObstacles)]
    : nodeSlots;
}
