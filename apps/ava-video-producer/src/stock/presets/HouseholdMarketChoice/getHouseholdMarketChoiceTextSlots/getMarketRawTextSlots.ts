import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  HOUSEHOLD_MARKET_ITEM,
  HOUSEHOLD_MARKET_UNIT_HALF_STROKE,
  createMarketNeighbor,
  getMarketBasketTotal,
  getMarketSlotDiagnostic,
  type MarketFramePose,
  type MarketThemeMetrics,
} from "../HouseholdMarketChoiceTextGeometry";
import { getMarketObstacleBoxes } from "./getMarketObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { Input } from "../HouseholdMarketChoice.schema";

/** Shared theme, timeline, and stroke metrics for Household Market slots. */
export type MarketBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly MarketFramePose[];
  metrics: Readonly<MarketThemeMetrics>;
};

function _getRawSlotBands(slot: SingleLineTextSlot): StockSlotLineBox[] {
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

function _finalizeRawStaticSlot(
  context: Readonly<MarketBuildContext>,
  baseSlot: SingleLineTextSlot,
  includeBoxNeighbor: boolean,
  includeShapeNeighbor: boolean,
  motionKinds: ReadonlyArray<"travel" | "reveal">,
): SingleLineTextSlot {
  const { input, theme, timeline, metrics } = context;
  const obstacles = timeline.flatMap((pose) => {
    return getMarketObstacleBoxes(input, pose, metrics);
  });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: _getRawSlotBands(baseSlot),
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.height,
      },
      obstacles,
    }),
    ...getMarketSlotDiagnostic({
      theme,
      boxNeighbor: includeBoxNeighbor
        ? createMarketNeighbor("market.product", "sketch.box")
        : undefined,
      shapeNeighbor: includeShapeNeighbor
        ? createMarketNeighbor("market.scenery", "sketch.shape")
        : undefined,
      motionKinds,
      motionNeighbor: createMarketNeighbor(
        "market.travel",
        "motion.travel.easing",
      ),
    }),
  };
}

function _buildProductPriceSlots(
  context: Readonly<MarketBuildContext>,
): SingleLineTextSlot[] {
  const { input, theme } = context;
  const secondary = theme.semantic.text.graphic.secondary;
  return input.products.map((product, index) => {
    const baseSlot: SingleLineTextSlot = {
      item: HOUSEHOLD_MARKET_ITEM,
      slotId: `products.${index}.price`,
      fieldPath: ["products", index, "price"],
      tokenPath: "text.graphic.secondary",
      policy: "single-line",
      text: String(product.price),
      role: secondary,
      fontSize: secondary.fontSize,
      x: 120 + index * 176,
      y: 216,
      width: 156,
      anchor: "middle",
      classicValidation: { policy: "unbounded" },
      availableBounds: STOCK_TEXT_CANVAS,
    };
    return _finalizeRawStaticSlot(context, baseSlot, true, true, [
      "travel",
      "reveal",
    ]);
  });
}

function _getTenderInnerBounds(
  input: Readonly<Input>,
  timeline: readonly MarketFramePose[],
): { availableBounds: StockTextRectangle; halfInnerX: number } {
  const settledPose = timeline[timeline.length - 1];
  const halfInnerX =
    input.tender === "cash"
      ? 27 - HOUSEHOLD_MARKET_UNIT_HALF_STROKE
      : 27.5 - HOUSEHOLD_MARKET_UNIT_HALF_STROKE;
  const halfInnerY =
    input.tender === "cash"
      ? 10 - HOUSEHOLD_MARKET_UNIT_HALF_STROKE
      : 15 - HOUSEHOLD_MARKET_UNIT_HALF_STROKE;
  const innerRect: StockTextRectangle = {
    x: settledPose.tenderX - halfInnerX,
    y: settledPose.tenderY - halfInnerY,
    width: halfInnerX * 2,
    height: halfInnerY * 2,
  };
  const availableBounds = timeline.reduce<StockTextRectangle>(
    (current, pose) => {
      return getIntersectedStockBounds(current, {
        x: STOCK_TEXT_CANVAS.x - (pose.tenderX - settledPose.tenderX),
        y: STOCK_TEXT_CANVAS.y - (pose.tenderY - settledPose.tenderY),
        width: STOCK_TEXT_CANVAS.width,
        height: STOCK_TEXT_CANVAS.height,
      });
    },
    innerRect,
  );
  return { availableBounds, halfInnerX };
}

function _buildTenderTotalSlot(
  context: Readonly<MarketBuildContext>,
): SingleLineTextSlot {
  const { input, theme, timeline } = context;
  const valueRole = theme.semantic.text.graphic.value;
  const settledPose = timeline[timeline.length - 1];
  const { availableBounds, halfInnerX } = _getTenderInnerBounds(
    input,
    timeline,
  );
  return {
    item: HOUSEHOLD_MARKET_ITEM,
    slotId: "tender.total",
    fieldPath: ["products"],
    tokenPath: "text.graphic.value",
    policy: "single-line",
    text: String(getMarketBasketTotal(input)),
    role: valueRole,
    fontSize: valueRole.fontSize,
    x: settledPose.tenderX,
    y: settledPose.tenderY + 5,
    width: halfInnerX * 2,
    anchor: "middle",
    classicValidation: { policy: "unbounded" },
    availableBounds,
    ...getMarketSlotDiagnostic({
      theme,
      shapeNeighbor: createMarketNeighbor("market.tender", "sketch.shape"),
      motionKinds: ["travel", "reveal"],
      motionNeighbor: createMarketNeighbor(
        "market.tender.travel",
        "motion.travel.easing",
      ),
    }),
  };
}

function _buildBalanceSlots(
  context: Readonly<MarketBuildContext>,
  total: number,
): SingleLineTextSlot[] {
  const { input, theme } = context;
  if (!input.showRemainingBalance) {
    return [];
  }
  const secondary = theme.semantic.text.graphic.secondary;
  const retained = input.availableCredits - total;
  const slot: SingleLineTextSlot = {
    item: HOUSEHOLD_MARKET_ITEM,
    slotId: "balance.value",
    fieldPath: ["availableCredits"],
    tokenPath: "text.graphic.secondary",
    policy: "single-line",
    text: String(retained),
    envelopeTexts:
      retained === input.availableCredits
        ? [String(retained)]
        : [String(input.availableCredits), String(retained)],
    role: secondary,
    fontSize: secondary.fontSize,
    x: 265,
    y: 521,
    width: 225,
    anchor: "end",
    classicValidation: { policy: "unbounded" },
    availableBounds: STOCK_TEXT_CANVAS,
  };
  return [
    _finalizeRawStaticSlot(context, slot, true, true, ["travel", "reveal"]),
  ];
}

/** Declares raw numeric price, checkout total, balance, and tender slots. */
export function getMarketRawTextSlots(
  context: Readonly<MarketBuildContext>,
): SingleLineTextSlot[] {
  const { input, theme } = context;
  const secondary = theme.semantic.text.graphic.secondary;
  const total = getMarketBasketTotal(input);
  const checkoutTotalSlot = _finalizeRawStaticSlot(
    context,
    {
      item: HOUSEHOLD_MARKET_ITEM,
      slotId: "checkout.total",
      fieldPath: ["products"],
      tokenPath: "text.graphic.secondary",
      policy: "single-line",
      text: String(total),
      role: secondary,
      fontSize: secondary.fontSize,
      x: 550,
      y: 521,
      width: 90,
      classicValidation: { policy: "unbounded" },
      availableBounds: STOCK_TEXT_CANVAS,
    },
    true,
    true,
    ["travel", "reveal"],
  );
  return [
    ..._buildProductPriceSlots(context),
    checkoutTotalSlot,
    ..._buildBalanceSlots(context, total),
    _buildTenderTotalSlot(context),
  ];
}
