import {
  HOUSEHOLD_MARKET_UNIT_HALF_STROKE,
  type MarketFramePose,
  type MarketThemeMetrics,
} from "../HouseholdMarketChoiceTextGeometry";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../HouseholdMarketChoice.schema";

type MarketProductSymbol = Input["products"][number]["symbol"];

type MarketPoint2D = {
  x: number;
  y: number;
};

type MiterCornerOptions = {
  before: Readonly<MarketPoint2D>;
  vertex: Readonly<MarketPoint2D>;
  after: Readonly<MarketPoint2D>;
  halfStroke: number;
};

const RETAILER_SCALE = 52 / 48;
const SHOPPER_SCALE = 32 / 48;
const SVG_MITER_LIMIT = 4;

function _getUnitVector(
  origin: Readonly<MarketPoint2D>,
  target: Readonly<MarketPoint2D>,
): MarketPoint2D | undefined {
  const length = Math.hypot(target.x - origin.x, target.y - origin.y);
  if (length === 0) {
    return undefined;
  }
  return {
    x: (target.x - origin.x) / length,
    y: (target.y - origin.y) / length,
  };
}

function _getOuterCorner(
  vertex: Readonly<MarketPoint2D>,
  unitEdge: Readonly<MarketPoint2D>,
  unitBisector: Readonly<MarketPoint2D>,
  halfStroke: number,
): MarketPoint2D {
  const normalX = -unitEdge.y;
  const normalY = unitEdge.x;
  const sign =
    normalX * unitBisector.x + normalY * unitBisector.y >= 0 ? 1 : -1;
  return {
    x: vertex.x + sign * normalX * halfStroke,
    y: vertex.y + sign * normalY * halfStroke,
  };
}

function _getBoxFromPoints(points: readonly MarketPoint2D[]): StockObstacleBox {
  const xs = points.map((point) => {
    return point.x;
  });
  const ys = points.map((point) => {
    return point.y;
  });
  return {
    xMin: Math.min(...xs),
    xMax: Math.max(...xs),
    yMin: Math.min(...ys),
    yMax: Math.max(...ys),
  };
}

function _getMiterCornerBox({
  before,
  vertex,
  after,
  halfStroke,
}: Readonly<MiterCornerOptions>): StockObstacleBox | undefined {
  const unitIn = _getUnitVector(vertex, before);
  const unitOut = _getUnitVector(vertex, after);
  if (!unitIn || !unitOut) {
    return undefined;
  }
  const bisectorX = -(unitIn.x + unitOut.x);
  const bisectorY = -(unitIn.y + unitOut.y);
  const bisectorLength = Math.hypot(bisectorX, bisectorY);
  const sinHalfAngle =
    Math.hypot(unitIn.x - unitOut.x, unitIn.y - unitOut.y) / 2;
  if (bisectorLength <= 1e-12 || sinHalfAngle <= 0) {
    return undefined;
  }
  const unitBisector = {
    x: bisectorX / bisectorLength,
    y: bisectorY / bisectorLength,
  };
  const firstCorner = _getOuterCorner(vertex, unitIn, unitBisector, halfStroke);
  const secondCorner = _getOuterCorner(
    vertex,
    unitOut,
    unitBisector,
    halfStroke,
  );
  const miterDistance = halfStroke / sinHalfAngle;
  const tip = {
    x: vertex.x + unitBisector.x * miterDistance,
    y: vertex.y + unitBisector.y * miterDistance,
  };
  return _getBoxFromPoints(
    1 / sinHalfAngle <= SVG_MITER_LIMIT
      ? [vertex, firstCorner, tip, secondCorner]
      : [vertex, firstCorner, secondCorner],
  );
}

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
  first: Readonly<MarketPoint2D>,
  second: Readonly<MarketPoint2D>,
  half: number,
): StockObstacleBox {
  return {
    xMin: Math.min(first.x, second.x) - half,
    xMax: Math.max(first.x, second.x) + half,
    yMin: Math.min(first.y, second.y) - half,
    yMax: Math.max(first.y, second.y) + half,
  };
}

function _getShopperBoxes(
  pose: Readonly<MarketFramePose>,
  metrics: Readonly<MarketThemeMetrics>,
): StockObstacleBox[] {
  const { x, y, handX, handY } = pose.shopper;
  const half = metrics.personHalfStroke;
  const shoulder = { x, y };
  const elbow = { x: x - 12, y: handY + 8 };
  const hand = { x: handX, y: handY };
  const elbowMiter = _getMiterCornerBox({
    before: shoulder,
    vertex: elbow,
    after: hand,
    halfStroke: half,
  });
  return [
    {
      xMin: x - (10 + half) * SHOPPER_SCALE,
      xMax: x + (10 + half) * SHOPPER_SCALE,
      yMin: y - (21 + half) * SHOPPER_SCALE,
      yMax: y + (25 + half) * SHOPPER_SCALE,
    },
    _getSegmentBox(shoulder, elbow, half),
    _getSegmentBox(elbow, hand, half),
    ...(elbowMiter ? [elbowMiter] : []),
    {
      xMin: handX - 3.5,
      xMax: handX + 3.5,
      yMin: handY - 3.5,
      yMax: handY + 3.5,
    },
    ...(pose.tenderArmVisible
      ? [_getSegmentBox(shoulder, { x: x + 12, y: y + 10 }, half)]
      : []),
  ];
}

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

function _getProductSymbolBoxes(
  symbol: MarketProductSymbol,
  centerX: number,
  centerY: number,
  half: number,
): StockObstacleBox[] {
  if (symbol === "grain") {
    const diag = half * Math.SQRT1_2;
    return [
      {
        xMin: centerX + Math.min(-half, -9 - diag),
        xMax: centerX + Math.max(half, 9 + diag),
        yMin: centerY + Math.min(-13, -12 - diag),
        yMax: centerY + Math.max(12, 1 + diag),
      },
    ];
  }
  const span = PRODUCT_SYMBOL_SPANS[symbol];
  const baseBox: StockObstacleBox = {
    xMin: centerX + span.xMin - half,
    xMax: centerX + span.xMax + half,
    yMin: centerY + span.yMin - half,
    yMax: centerY + span.yMax + half,
  };
  if (symbol !== "vegetables") {
    return [baseBox];
  }
  const bottomMiter = _getMiterCornerBox({
    before: { x: centerX + 9, y: centerY },
    vertex: { x: centerX, y: centerY + 15 },
    after: { x: centerX - 9, y: centerY },
    halfStroke: half,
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
