import { prop } from "@avandar/utils";
import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  createPocketNeighbor,
  getPocketSlotDiagnostic,
  POCKET_UNIT_HALF_STROKE,
  type PocketThemeMetrics,
} from "../PocketInferenceTextGeometry";
import {
  createPocketBaseSlot,
  getPocketEdgesFromRectangle,
  getPocketIntersectedRectangles,
  getPocketRoundedInnerBounds,
  type PocketInternalSlotContext,
  type PocketRoundedContainer,
  type PocketSlotSeed,
} from "./getPocketSlotHelpers";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";

const CARTRIDGE_UNDERLINE: StockObstacleBox = {
  xMin: 214,
  xMax: 746,
  yMin: 192 - POCKET_UNIT_HALF_STROKE,
  yMax: 192 + POCKET_UNIT_HALF_STROKE,
};

function _getCartridgeContainers(
  cartridgeY: number,
  metrics: Readonly<PocketThemeMetrics>,
): PocketRoundedContainer[] {
  const deltaY = cartridgeY - 130;
  const seated = cartridgeY >= 122 && cartridgeY + 72 <= 210;
  return [
    {
      left: 202,
      top: 130,
      width: 556,
      height: 72,
      radius: metrics.cartridgeRadius,
      strokeHalf: POCKET_UNIT_HALF_STROKE,
    },
    {
      left: metrics.deviceX,
      top: 90 - deltaY,
      width: metrics.deviceWidth,
      height: 414,
      radius: metrics.deviceRadius,
      strokeHalf: metrics.defaultHalf,
    },
    ...(seated
      ? [
          {
            left: 194,
            top: 122 - deltaY,
            width: 572,
            height: 88,
            radius: metrics.socketRadius,
            strokeHalf: POCKET_UNIT_HALF_STROKE,
          },
        ]
      : []),
  ];
}

function _getCartridgePoseBounds(
  slot: WrappedTextSlot,
  cartridgeY: number,
  metrics: Readonly<PocketThemeMetrics>,
): StockTextRectangle {
  const deltaY = cartridgeY - 130;
  const canvasBounds: StockTextRectangle = {
    x: STOCK_TEXT_CANVAS.x,
    y: STOCK_TEXT_CANVAS.y - deltaY,
    width: STOCK_TEXT_CANVAS.width,
    height: STOCK_TEXT_CANVAS.height,
  };
  const containerBounds = _getCartridgeContainers(cartridgeY, metrics).map(
    (container) => {
      return getPocketRoundedInnerBounds(slot, container);
    },
  );
  return getPocketIntersectedRectangles([canvasBounds, ...containerBounds]);
}

function _getCartridgeSeeds(
  context: Readonly<PocketInternalSlotContext>,
): PocketSlotSeed[] {
  const { input } = context;
  return [
    {
      fieldPath: ["model", "label"],
      text: input.model.label,
      x: 220,
      y: 154,
      width: 300,
      fontSize: 14,
      maxLines: 2,
    },
    {
      fieldPath: ["model", "detail"],
      text: input.model.detail,
      x: 544,
      y: 148,
      width: 198,
      fontSize: 12,
      maxLines: 3,
    },
  ];
}

/** Returns declared cartridge slots across all visible arrival poses. */
export function getPocketCartridgeSlots(
  context: Readonly<PocketInternalSlotContext>,
): WrappedTextSlot[] {
  const { theme, metrics, timeline } = context;
  const visibleYs = timeline
    .filter((pose) => {
      return pose.cartridgeVisible;
    })
    .map(prop("cartridgeY"));
  const sampledYs = visibleYs.length > 0 ? visibleYs : [130];
  const diagnostic = getPocketSlotDiagnostic({
    theme,
    boxNeighbor: createPocketNeighbor("model.cartridge", "sketch.box"),
    shapeNeighbor: createPocketNeighbor("model.underline", "sketch.shape"),
    motionNeighbor: createPocketNeighbor(
      "model.cartridge",
      "motion.reveal.easing",
    ),
  });
  return _getCartridgeSeeds(context).map((seed) => {
    const baseSlot = createPocketBaseSlot(seed, theme, diagnostic);
    const bounds = getPocketIntersectedRectangles(
      sampledYs.map((cartridgeY) => {
        return _getCartridgePoseBounds(baseSlot, cartridgeY, metrics);
      }),
    );
    return {
      ...baseSlot,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getStockSlotLineBounds(baseSlot),
        initial: getPocketEdgesFromRectangle(bounds),
        obstacles: [CARTRIDGE_UNDERLINE],
      }),
    };
  });
}
