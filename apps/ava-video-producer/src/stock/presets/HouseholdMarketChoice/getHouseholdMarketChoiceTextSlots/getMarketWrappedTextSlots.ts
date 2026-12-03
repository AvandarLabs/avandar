import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  HOUSEHOLD_MARKET_ITEM,
  createMarketNeighbor,
  getMarketSlotDiagnostic,
} from "../HouseholdMarketChoiceTextGeometry";
import { getMarketObstacleBoxes } from "./getMarketObstacleBoxes";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { MarketBuildContext } from "./getMarketRawTextSlots";

const STATIC_MARKET_MOTION = ["travel", "reveal"] as const;

function _finalizeWrappedSlot(
  context: Readonly<MarketBuildContext>,
  baseSlot: WrappedTextSlot,
): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const obstacles = timeline.flatMap((pose) => {
    return getMarketObstacleBoxes(input, pose, metrics);
  });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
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
      boxNeighbor: createMarketNeighbor("market.product", "sketch.box"),
      shapeNeighbor: createMarketNeighbor("market.scenery", "sketch.shape"),
      motionKinds: STATIC_MARKET_MOTION,
      motionNeighbor: createMarketNeighbor(
        "market.travel",
        "motion.travel.easing",
      ),
    }),
  };
}

function _getHeaderAndRoleSlots(
  context: Readonly<MarketBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const caption = getStockLabelSlot(
    theme,
    HOUSEHOLD_MARKET_ITEM,
    ["scenarioCaption"],
    input.scenarioCaption,
    40,
    36,
    880,
    16,
    3,
  );
  const roleRows: ReadonlyArray<[string, string, number, number]> = [
    ["shopper", input.labels.shopper, 40, 230],
    ["retailer", input.labels.retailer, 710, 210],
  ];
  return [
    caption,
    ...roleRows.map(([key, text, x, width]) => {
      return getStockLabelSlot(
        theme,
        HOUSEHOLD_MARKET_ITEM,
        ["labels", key],
        text,
        x,
        340,
        width,
        14,
        3,
      );
    }),
  ];
}

function _getRemainingSlot(
  context: Readonly<MarketBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  if (!input.showRemainingBalance) {
    return [];
  }
  return [
    getStockLabelSlot(
      theme,
      HOUSEHOLD_MARKET_ITEM,
      ["labels", "remaining"],
      input.labels.remaining,
      40,
      521,
      190,
      12,
      3,
    ),
  ];
}

function _getCheckoutLabelSlots(
  context: Readonly<MarketBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const rowSpecs: ReadonlyArray<[string, string, number, number]> = [
    ["total", input.labels.total, 280, 220],
    ["unit", input.labels.unit, 640, 190],
  ];
  const tender = getStockLabelSlot(
    theme,
    HOUSEHOLD_MARKET_ITEM,
    ["labels", "tender"],
    input.labels.tender,
    40,
    577,
    880,
    14,
    1,
  );
  return [
    ..._getRemainingSlot(context),
    ...rowSpecs.map(([key, text, x, width]) => {
      return getStockLabelSlot(
        theme,
        HOUSEHOLD_MARKET_ITEM,
        ["labels", key],
        text,
        x,
        521,
        width,
        12,
        3,
      );
    }),
    tender,
  ];
}

/** Declares all wrapped caption, role, shelf product, and checkout labels. */
export function getMarketWrappedTextSlots(
  context: Readonly<MarketBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const productSlots = input.products.map((product, index) => {
    return getStockLabelSlot(
      theme,
      HOUSEHOLD_MARKET_ITEM,
      ["products", index, "label"],
      product.label,
      42 + index * 176,
      128,
      156,
      14,
      4,
    );
  });
  return [
    ..._getHeaderAndRoleSlots(context),
    ...productSlots,
    ..._getCheckoutLabelSlots(context),
  ].map((slot) => {
    return _finalizeWrappedSlot(context, slot);
  });
}
