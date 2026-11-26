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
import { getMarketStaticObstaclesForPose } from "./getMarketObstacleBoxes";
import type { WrappedTextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { MarketBuildContext } from "./getMarketRawTextSlots";

type WrappedSlotSpec = {
  slot: WrappedTextSlot;
  box: boolean;
  shape: boolean;
  motionKinds: ReadonlyArray<"travel" | "reveal">;
};

function _finalizeWrappedSlot(
  context: Readonly<MarketBuildContext>,
  spec: Readonly<WrappedSlotSpec>,
): WrappedTextSlot {
  const { theme, timeline, metrics } = context;
  const obstacles = timeline.flatMap((pose) => {
    return getMarketStaticObstaclesForPose(pose, metrics);
  });
  return {
    ...spec.slot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(spec.slot),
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
      boxNeighbor: spec.box
        ? createMarketNeighbor("market.product", "sketch.box")
        : undefined,
      shapeNeighbor: spec.shape
        ? createMarketNeighbor("market.scenery", "sketch.shape")
        : undefined,
      motionKinds: spec.motionKinds,
      motionNeighbor: spec.motionKinds.length
        ? createMarketNeighbor("market.travel", "motion.travel.easing")
        : undefined,
    }),
  };
}

function _getHeaderAndRoleSpecs(
  context: Readonly<MarketBuildContext>,
): WrappedSlotSpec[] {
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
    { slot: caption, box: false, shape: false, motionKinds: [] },
    ...roleRows.map(([key, text, x, width]): WrappedSlotSpec => {
      return {
        slot: getStockLabelSlot(
          theme,
          HOUSEHOLD_MARKET_ITEM,
          ["labels", key],
          text,
          x,
          340,
          width,
          14,
          3,
        ),
        box: true,
        shape: true,
        motionKinds: ["travel", "reveal"],
      };
    }),
  ];
}

function _getRemainingSpec(
  context: Readonly<MarketBuildContext>,
): WrappedSlotSpec[] {
  const { input, theme } = context;
  if (!input.showRemainingBalance) {
    return [];
  }
  return [
    {
      slot: getStockLabelSlot(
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
      box: false,
      shape: true,
      motionKinds: ["travel", "reveal"],
    },
  ];
}

function _getCheckoutLabelSpecs(
  context: Readonly<MarketBuildContext>,
): WrappedSlotSpec[] {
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
    ..._getRemainingSpec(context),
    ...rowSpecs.map(([key, text, x, width]): WrappedSlotSpec => {
      return {
        slot: getStockLabelSlot(
          theme,
          HOUSEHOLD_MARKET_ITEM,
          ["labels", key],
          text,
          x,
          521,
          width,
          12,
          3,
        ),
        box: false,
        shape: true,
        motionKinds: ["travel", "reveal"],
      };
    }),
    { slot: tender, box: false, shape: false, motionKinds: [] },
  ];
}

/** Declares all wrapped caption, role, shelf product, and checkout labels. */
export function getMarketWrappedTextSlots(
  context: Readonly<MarketBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const productSpecs: WrappedSlotSpec[] = input.products.map(
    (product, index) => {
      return {
        slot: getStockLabelSlot(
          theme,
          HOUSEHOLD_MARKET_ITEM,
          ["products", index, "label"],
          product.label,
          42 + index * 176,
          128,
          156,
          14,
          4,
        ),
        box: false,
        shape: false,
        motionKinds: [],
      };
    },
  );
  return [
    ..._getHeaderAndRoleSpecs(context),
    ...productSpecs,
    ..._getCheckoutLabelSpecs(context),
  ].map((spec) => {
    return _finalizeWrappedSlot(context, spec);
  });
}
