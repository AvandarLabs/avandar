import {
  getStrokeMiterJoinBox,
  type StrokePoint,
} from "../../../primitives/getStrokeObstacleBoxes";
import {
  HOUSEHOLD_MARKET_UNIT_HALF_STROKE,
  type MarketFramePose,
  type MarketThemeMetrics,
} from "../HouseholdMarketChoiceTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../HouseholdMarketChoice.schema";

type MarketProductSymbol = Input["products"][number]["symbol"];

const RETAILER_SCALE = 52 / 48;
const SHOPPER_SCALE = 32 / 48;

const PRODUCT_SYMBOL_SPANS = {
  beans: {
    xMin: -12.372695,
    xMax: 18.118024,
    yMin: -11.522735,
    yMax: 11.781918,
  },
  soap: { xMin: -13, xMax: 13, yMin: -11.5, yMax: 11.5 },
  vegetables: { xMin: -400 / 31, xMax: 400 / 31, yMin: -12.5, yMax: 15 },
} as const;

function _getStaticSceneryBoxes(
  metrics: Readonly<MarketThemeMetrics>,
): StockObstacleBox[] {
  const shelfHalf = metrics.emphasisHalfStroke;
  const basketHalf = metrics.defaultHalfStroke;
  const personHalf = metrics.personHalfStroke;
  return [
    {
      xMin: 40 - shelfHalf,
      xMax: 922 + shelfHalf,
      yMin: 288 - shelfHalf,
      yMax: 304,
    },
    {
      xMin: 790 - (10 + personHalf) * RETAILER_SCALE,
      xMax: 790 + (19 + personHalf) * RETAILER_SCALE,
      yMin: 414 - (21 + personHalf) * RETAILER_SCALE,
      yMax: 414 + (25 + personHalf) * RETAILER_SCALE,
    },
    {
      xMin: 285 - basketHalf,
      xMax: 568 + basketHalf,
      yMin: 359.5 - basketHalf,
      yMax: 465 + basketHalf,
    },
  ];
}

function _getSegmentBox(
  firstPoint: Readonly<StrokePoint>,
  secondPoint: Readonly<StrokePoint>,
  halfStroke: number,
): StockObstacleBox {
  return {
    xMin: Math.min(firstPoint.x, secondPoint.x) - halfStroke,
    xMax: Math.max(firstPoint.x, secondPoint.x) + halfStroke,
    yMin: Math.min(firstPoint.y, secondPoint.y) - halfStroke,
    yMax: Math.max(firstPoint.y, secondPoint.y) + halfStroke,
  };
}

function _getShopperBoxes(
  pose: Readonly<MarketFramePose>,
  metrics: Readonly<MarketThemeMetrics>,
): StockObstacleBox[] {
  const { x, y, handX, handY } = pose.shopper;
  const halfStroke = metrics.personHalfStroke;
  const shoulder = { x, y };
  const elbow = { x: x - 12, y: handY + 8 };
  const hand = { x: handX, y: handY };
  const elbowMiter = getStrokeMiterJoinBox({
    previousPoint: shoulder,
    vertexPoint: elbow,
    nextPoint: hand,
    halfStroke,
    minimumLength: 0,
    minimumBisectorLength: 1e-12,
    minimumSinHalfAngle: 0,
  });
  return [
    {
      xMin: x - (10 + halfStroke) * SHOPPER_SCALE,
      xMax: x + (10 + halfStroke) * SHOPPER_SCALE,
      yMin: y - (21 + halfStroke) * SHOPPER_SCALE,
      yMax: y + (25 + halfStroke) * SHOPPER_SCALE,
    },
    _getSegmentBox(shoulder, elbow, halfStroke),
    _getSegmentBox(elbow, hand, halfStroke),
    ...(elbowMiter ? [elbowMiter] : []),
    {
      xMin: handX - 3.5,
      xMax: handX + 3.5,
      yMin: handY - 3.5,
      yMax: handY + 3.5,
    },
    ...(pose.tenderArmVisible
      ? [_getSegmentBox(shoulder, { x: x + 12, y: y + 10 }, halfStroke)]
      : []),
  ];
}

function _getProductSymbolBoxes(
  symbol: MarketProductSymbol,
  centerX: number,
  centerY: number,
  halfStroke: number,
): StockObstacleBox[] {
  if (symbol === "grain") {
    const diagonal = halfStroke * Math.SQRT1_2;
    return [
      {
        xMin: centerX + Math.min(-halfStroke, -9 - diagonal),
        xMax: centerX + Math.max(halfStroke, 9 + diagonal),
        yMin: centerY + Math.min(-13, -12 - diagonal),
        yMax: centerY + Math.max(12, 1 + diagonal),
      },
    ];
  }
  const span = PRODUCT_SYMBOL_SPANS[symbol];
  const baseBox: StockObstacleBox = {
    xMin: centerX + span.xMin - halfStroke,
    xMax: centerX + span.xMax + halfStroke,
    yMin: centerY + span.yMin - halfStroke,
    yMax: centerY + span.yMax + halfStroke,
  };
  if (symbol !== "vegetables") {
    return [baseBox];
  }
  const bottomMiter = getStrokeMiterJoinBox({
    previousPoint: { x: centerX + 9, y: centerY },
    vertexPoint: { x: centerX, y: centerY + 15 },
    nextPoint: { x: centerX - 9, y: centerY },
    halfStroke,
    minimumLength: 0,
    minimumBisectorLength: 1e-12,
    minimumSinHalfAngle: 0,
  });
  return bottomMiter ? [baseBox, bottomMiter] : [baseBox];
}

/**
 * Collects shelf, retailer, basket, product card and symbol outline, shopper,
 * arm miter/bevel, and tender obstacle boxes at `pose` for all static labels.
 */
export function getMarketObstacleBoxes(
  input: Readonly<Input>,
  pose: Readonly<MarketFramePose>,
  metrics: Readonly<MarketThemeMetrics>,
): StockObstacleBox[] {
  const productHalf = metrics.defaultHalfStroke;
  const productBoxes = pose.products.flatMap((product, index) => {
    const cardBox: StockObstacleBox = {
      xMin: product.x - 23 - productHalf,
      xMax: product.x + 23 + productHalf,
      yMin: product.y - 24 - productHalf,
      yMax: product.y + 24 + productHalf,
    };
    return [
      cardBox,
      ..._getProductSymbolBoxes(
        input.products[index].symbol,
        product.x,
        product.y,
        metrics.outlineHalfStroke,
      ),
    ];
  });
  const tenderBox: StockObstacleBox = {
    xMin: pose.tenderX - 33 - HOUSEHOLD_MARKET_UNIT_HALF_STROKE,
    xMax: pose.tenderX + 33 + HOUSEHOLD_MARKET_UNIT_HALF_STROKE,
    yMin: pose.tenderY - 15 - HOUSEHOLD_MARKET_UNIT_HALF_STROKE,
    yMax: pose.tenderY + 15 + HOUSEHOLD_MARKET_UNIT_HALF_STROKE,
  };
  return [
    ..._getStaticSceneryBoxes(metrics),
    ...productBoxes,
    ..._getShopperBoxes(pose, metrics),
    tenderBox,
  ];
}
