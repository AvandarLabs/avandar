import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  getStockTextPaint,
  STOCK_TEXT_CANVAS,
} from "../../../primitives/stockTextSlots";
import {
  createShelfNeighbor,
  getShelfSlotDiagnostic,
  type ShelfFramePose,
  type ShelfThemeMetrics,
} from "../RetailShelfReplenishmentTextGeometry";
import {
  createShelfBaseSlot,
  createShelfSecondaryRawSlot,
  getShelfSlotLineBands,
  shelfRectangleToEdges,
} from "./getShelfSlotHelpers";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { Input } from "../RetailShelfReplenishment.schema";

type ShelfGoodContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  metrics: ShelfThemeMetrics;
  timeline: readonly ShelfFramePose[];
  staticObstacles: readonly StockObstacleBox[];
  dynamicObstaclesByPose: ReadonlyArray<readonly StockObstacleBox[]>;
};

function _getClearedBoundsAcrossPoses(
  bands: readonly StockSlotLineBox[],
  staticObstacles: readonly StockObstacleBox[],
  dynamicObstaclesByPose: ReadonlyArray<readonly StockObstacleBox[]>,
): StockTextRectangle {
  const staticBounds = getBoundsClearedOfObstacles({
    bands,
    initial: shelfRectangleToEdges(STOCK_TEXT_CANVAS),
    obstacles: staticObstacles,
  });
  return dynamicObstaclesByPose.reduce<StockTextRectangle>(
    (bounds, dynamic) => {
      const poseBounds = getBoundsClearedOfObstacles({
        bands,
        initial: shelfRectangleToEdges(staticBounds),
        obstacles: dynamic,
      });
      return getIntersectedStockBounds(bounds, poseBounds);
    },
    staticBounds,
  );
}

function _createGoodLabelSlot(
  goodIndex: number,
  context: Readonly<ShelfGoodContext>,
): WrappedTextSlot {
  const good = context.input.goods[goodIndex];
  const base = createShelfBaseSlot(
    {
      fieldPath: ["goods", goodIndex, "label"],
      text: good.label,
      x: 42,
      y: 170 + goodIndex * 105,
      width: 108,
      fontSize: 12,
      maxLines: 5,
    },
    context.theme,
    getShelfSlotDiagnostic({
      theme: context.theme,
      boxNeighbor: createShelfNeighbor(
        `goods.${goodIndex}.guide`,
        "sketch.box",
      ),
      shapeNeighbor: createShelfNeighbor(
        `goods.${goodIndex}.shelf`,
        "sketch.shape",
      ),
      motionNeighbor: createShelfNeighbor(
        "units.travel",
        "motion.travel.easing",
      ),
    }),
  );
  return {
    ...base,
    availableBounds: _getClearedBoundsAcrossPoses(
      getShelfSlotLineBands(base),
      context.staticObstacles,
      context.dynamicObstaclesByPose,
    ),
  };
}

function _createGoodQuantitySlot(
  goodIndex: number,
  context: Readonly<ShelfGoodContext>,
): SingleLineTextSlot {
  const seen = [
    ...new Set(
      context.timeline.map((pose) => {
        return String(pose.shelfQuantities[goodIndex]);
      }),
    ),
  ];
  const base = createShelfSecondaryRawSlot(
    {
      fieldPath: ["goods", goodIndex, "quantity"],
      text: seen[0],
      envelopeTexts: seen.length > 1 ? seen : undefined,
      x: 42,
      y: 252 + goodIndex * 105,
      width: STOCK_TEXT_CANVAS.width,
      diagnostic: getShelfSlotDiagnostic({
        theme: context.theme,
        boxNeighbor: createShelfNeighbor(
          `goods.${goodIndex}.guide`,
          "sketch.box",
        ),
        shapeNeighbor: createShelfNeighbor(
          `goods.${goodIndex}.shelf`,
          "sketch.shape",
        ),
        motionNeighbor: createShelfNeighbor(
          "units.travel",
          "motion.travel.easing",
        ),
      }),
    },
    context.theme,
  );
  const paint = getStockTextPaint(base);
  const bands: StockSlotLineBox[] = paint ? [paint] : [];
  return {
    ...base,
    availableBounds: _getClearedBoundsAcrossPoses(
      bands,
      context.staticObstacles,
      context.dynamicObstaclesByPose,
    ),
  };
}

/** Declares good label slots and optional raw quantity counter slots. */
export function getShelfGoodSlots(
  context: Readonly<ShelfGoodContext>,
): TextSlot[] {
  return context.input.goods.flatMap((_good, goodIndex) => {
    const label = _createGoodLabelSlot(goodIndex, context);
    if (!context.input.showQuantityLabels) {
      return [label];
    }
    return [label, _createGoodQuantitySlot(goodIndex, context)];
  });
}
