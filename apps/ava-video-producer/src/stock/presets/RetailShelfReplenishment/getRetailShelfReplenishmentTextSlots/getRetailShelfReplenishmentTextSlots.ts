import {
  getBoundsClearedOfObstacles,
  type StockObstacleBox,
} from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  createShelfNeighbor,
  getShelfSlotDiagnostic,
  getShelfThemeMetrics,
} from "../RetailShelfReplenishmentTextGeometry";
import { getShelfClearanceRelations } from "./getShelfClearanceRelations";
import { getShelfGoodSlots } from "./getShelfGoodSlots";
import {
  getShelfDynamicObstacles,
  getShelfStaticObstacles,
} from "./getShelfObstacles";
import {
  createShelfBaseSlot,
  getShelfSlotLineBands,
  shelfRectangleToEdges,
  type ShelfBaseSlotSeed,
} from "./getShelfSlotHelpers";
import { getShelfTimelineFromTheme } from "./getShelfTimelineFromTheme";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../RetailShelfReplenishment.schema";

type ShelfSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

type RailSlotSpec = {
  seed: ShelfBaseSlotSeed;
  boxNeighborId?: string;
  shapeNeighborId?: string;
  hasTravelMotion: boolean;
};

function _getClearedRailSlot(
  spec: Readonly<RailSlotSpec>,
  theme: ResolvedVideoTheme,
  staticObstacles: readonly StockObstacleBox[],
  dynamicObstaclesByPose: ReadonlyArray<readonly StockObstacleBox[]>,
): WrappedTextSlot {
  const diagnostic = getShelfSlotDiagnostic({
    theme,
    boxNeighbor: spec.boxNeighborId
      ? createShelfNeighbor(spec.boxNeighborId, "sketch.box")
      : undefined,
    shapeNeighbor: spec.shapeNeighborId
      ? createShelfNeighbor(spec.shapeNeighborId, "sketch.shape")
      : undefined,
    motionNeighbor: spec.hasTravelMotion
      ? createShelfNeighbor("shelf.travel", "motion.travel.easing")
      : undefined,
  });
  const base = createShelfBaseSlot(spec.seed, theme, diagnostic);
  const bands = getShelfSlotLineBands(base);
  const staticBounds = getBoundsClearedOfObstacles({
    bands,
    initial: shelfRectangleToEdges(STOCK_TEXT_CANVAS),
    obstacles: staticObstacles,
  });
  const availableBounds = dynamicObstaclesByPose.reduce<StockTextRectangle>(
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
  return { ...base, availableBounds };
}

function _getTopRailSpecs(input: Readonly<Input>): RailSlotSpec[] {
  const orderSpec: RailSlotSpec[] = input.showOrderSlip
    ? [
        {
          seed: {
            fieldPath: ["labels", "order"],
            text: input.labels.order,
            x: 42,
            y: 80,
            width: 470,
            fontSize: 14,
            maxLines: 2,
          },
          hasTravelMotion: false,
        },
      ]
    : [];
  return [
    ...orderSpec,
    {
      seed: {
        fieldPath: ["labels", "retailer"],
        text: input.labels.retailer,
        x: 570,
        y: 70,
        width: 340,
        fontSize: 14,
        maxLines: 3,
      },
      boxNeighborId: input.showOrderSlip ? "shelfOrder.slip" : undefined,
      shapeNeighborId: "shelfActors.retailerArm",
      hasTravelMotion: true,
    },
    {
      seed: {
        fieldPath: ["labels", "shopper"],
        text: input.labels.shopper,
        x: 570,
        y: 520,
        width: 340,
        fontSize: 14,
        maxLines: 3,
      },
      boxNeighborId: "shelfUnit.basket",
      shapeNeighborId: "shelfBasket",
      hasTravelMotion: true,
    },
  ];
}

function _getBottomRailSpecs(input: Readonly<Input>): RailSlotSpec[] {
  return [
    {
      seed: {
        fieldPath: ["labels", "delivery"],
        text: input.labels.delivery,
        x: 42,
        y: 116,
        width: 470,
        fontSize: 14,
        maxLines: 2,
      },
      boxNeighborId: "shelfStructure.guide",
      shapeNeighborId: "shelfStructure.rail",
      hasTravelMotion: false,
    },
    {
      seed: {
        fieldPath: ["labels", "unit"],
        text: input.labels.unit,
        x: 42,
        y: 512,
        width: 470,
        fontSize: 14,
        maxLines: 2,
      },
      boxNeighborId: "shelfStructure.guide",
      shapeNeighborId: "shelfStructure.rail",
      hasTravelMotion: false,
    },
    {
      seed: {
        fieldPath: ["scenarioCaption"],
        text: input.scenarioCaption,
        x: 42,
        y: 576,
        width: 870,
        fontSize: 12,
        maxLines: 2,
      },
      hasTravelMotion: false,
    },
  ];
}

function _getRailSpecs(input: Readonly<Input>): RailSlotSpec[] {
  return [..._getTopRailSpecs(input), ..._getBottomRailSpecs(input)];
}

function _clampClearedSlot(slot: TextSlot): TextSlot {
  return slot.availableBounds
    ? {
        ...slot,
        availableBounds: getIntersectedStockBounds(
          slot.availableBounds,
          slot.availableBounds,
        ),
      }
    : slot;
}

/**
 * Declares every painted text slot in `retail-shelf-replenishment` from
 * authored input and resolved theme tokens without React or motion hooks.
 */
export function getRetailShelfReplenishmentTextSlots({
  input,
  theme,
}: Readonly<ShelfSlotsOptions>): TextSlot[] {
  const metrics = getShelfThemeMetrics(theme);
  const timeline = getShelfTimelineFromTheme(input, theme);
  const staticObstacles = getShelfStaticObstacles(input, metrics);
  const dynamicObstaclesByPose = timeline.map((pose) => {
    return getShelfDynamicObstacles(input, pose, metrics);
  });
  const railSlots = _getRailSpecs(input).map((spec) => {
    return _getClearedRailSlot(
      spec,
      theme,
      staticObstacles,
      dynamicObstaclesByPose,
    );
  });
  const goodSlots = getShelfGoodSlots({
    input,
    theme,
    metrics,
    timeline,
    staticObstacles,
    dynamicObstaclesByPose,
  });
  const orderSlot = input.showOrderSlip ? railSlots.slice(0, 1) : [];
  const remainingRails = input.showOrderSlip ? railSlots.slice(1) : railSlots;
  return withStockTextClearance(
    [...orderSlot, ...goodSlots, ...remainingRails],
    getShelfClearanceRelations(input),
  ).map(_clampClearedSlot);
}
