import {
  HOUSEHOLD_MARKET_UNIT_HALF_STROKE,
  type MarketFramePose,
  type MarketThemeMetrics,
} from "../HouseholdMarketChoiceTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";

const RETAILER_SCALE = 52 / 48;
const SHOPPER_SCALE = 32 / 48;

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

function _getShopperBoxes(
  pose: Readonly<MarketFramePose>,
  metrics: Readonly<MarketThemeMetrics>,
): StockObstacleBox[] {
  const { x, y, handX, handY } = pose.shopper;
  const half = metrics.personHalfStroke;
  const elbowX = x - 12;
  const elbowY = handY + 8;
  return [
    {
      xMin: x - (10 + half) * SHOPPER_SCALE,
      xMax: x + (10 + half) * SHOPPER_SCALE,
      yMin: y - (21 + half) * SHOPPER_SCALE,
      yMax: y + (25 + half) * SHOPPER_SCALE,
    },
    {
      xMin: Math.min(x, elbowX) - half,
      xMax: Math.max(x, elbowX) + half,
      yMin: Math.min(y, elbowY) - half,
      yMax: Math.max(y, elbowY) + half,
    },
    {
      xMin: Math.min(elbowX, handX) - half,
      xMax: Math.max(elbowX, handX) + half,
      yMin: Math.min(elbowY, handY) - half,
      yMax: Math.max(elbowY, handY) + half,
    },
    {
      xMin: handX - 3.5,
      xMax: handX + 3.5,
      yMin: handY - 3.5,
      yMax: handY + 3.5,
    },
    ...(pose.tenderArmVisible
      ? [
          {
            xMin: x - half,
            xMax: x + 12 + half,
            yMin: y - half,
            yMax: y + 10 + half,
          },
        ]
      : []),
  ];
}

/**
 * Collects shelf, retailer, basket, product card, shopper, arm, and tender
 * obstacle boxes at `pose` for all static market labels and readouts.
 */
export function getMarketStaticObstaclesForPose(
  pose: Readonly<MarketFramePose>,
  metrics: Readonly<MarketThemeMetrics>,
): StockObstacleBox[] {
  const productHalf = metrics.defaultHalfStroke;
  const productBoxes = pose.products.map((product) => {
    return {
      xMin: product.x - 23 - productHalf,
      xMax: product.x + 23 + productHalf,
      yMin: product.y - 24 - productHalf,
      yMax: product.y + 24 + productHalf,
    };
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
