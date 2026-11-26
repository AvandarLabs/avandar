import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  createShelfNeighbor,
  getShelfSlotDiagnostic,
  getShelfThemeMetrics,
  type ShelfObstacle,
} from "../RetailShelfReplenishmentTextGeometry";
import {
  clearShelfObstacleBands,
  doesShelfCategoryContribute,
  doesShelfMotionStrictlyTighten,
} from "./clearShelfObstacleBands";
import { getShelfClearanceRelations } from "./getShelfClearanceRelations";
import { getShelfGoodBaseSlots } from "./getShelfGoodSlots";
import {
  getShelfDynamicObstacles,
  getShelfStaticObstacles,
} from "./getShelfObstacles";
import {
  createShelfBaseSlot,
  getShelfSlotLineBands,
  isBlankShelfSlot,
  type ShelfBaseSlotSeed,
} from "./getShelfSlotHelpers";
import { getShelfTimelineFromTheme } from "./getShelfTimelineFromTheme";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../RetailShelfReplenishment.schema";

type ShelfSlotsOptions = {
  input: Input;
  theme: ResolvedVideoTheme;
};

function _getTopRailSeeds(input: Readonly<Input>): ShelfBaseSlotSeed[] {
  const orderSeed: ShelfBaseSlotSeed[] = input.showOrderSlip
    ? [
        {
          fieldPath: ["labels", "order"],
          text: input.labels.order,
          x: 42,
          y: 80,
          width: 470,
          fontSize: 14,
          maxLines: 2,
        },
      ]
    : [];
  return [
    ...orderSeed,
    {
      fieldPath: ["labels", "retailer"],
      text: input.labels.retailer,
      x: 570,
      y: 70,
      width: 340,
      fontSize: 14,
      maxLines: 3,
    },
    {
      fieldPath: ["labels", "shopper"],
      text: input.labels.shopper,
      x: 570,
      y: 520,
      width: 340,
      fontSize: 14,
      maxLines: 3,
    },
  ];
}

function _getBottomRailSeeds(input: Readonly<Input>): ShelfBaseSlotSeed[] {
  return [
    {
      fieldPath: ["labels", "delivery"],
      text: input.labels.delivery,
      x: 42,
      y: 116,
      width: 470,
      fontSize: 14,
      maxLines: 2,
    },
    {
      fieldPath: ["labels", "unit"],
      text: input.labels.unit,
      x: 42,
      y: 512,
      width: 470,
      fontSize: 14,
      maxLines: 2,
    },
    {
      fieldPath: ["scenarioCaption"],
      text: input.scenarioCaption,
      x: 42,
      y: 576,
      width: 870,
      fontSize: 12,
      maxLines: 2,
    },
  ];
}

function _getSlotDiagnostic(
  slot: Readonly<TextSlot>,
  theme: ResolvedVideoTheme,
  obstacles: readonly ShelfObstacle[],
  baseRect: NonNullable<TextSlot["availableBounds"]>,
  allRect: NonNullable<TextSlot["availableBounds"]>,
): ReturnType<typeof getShelfSlotDiagnostic> {
  const bands = getShelfSlotLineBands(slot);
  const boxRect = clearShelfObstacleBands(
    bands,
    baseRect,
    obstacles.filter((item) => {
      return item.kind === "box";
    }),
  );
  const shapeRect = clearShelfObstacleBands(
    bands,
    baseRect,
    obstacles.filter((item) => {
      return item.kind === "shape";
    }),
  );
  const withoutTravel = clearShelfObstacleBands(
    bands,
    baseRect,
    obstacles.filter((item) => {
      return item.motions.length === 0;
    }),
  );
  const hasTravel = doesShelfMotionStrictlyTighten(withoutTravel, allRect);
  return getShelfSlotDiagnostic({
    theme,
    boxNeighbor: doesShelfCategoryContribute(baseRect, allRect, boxRect)
      ? createShelfNeighbor(slot.slotId, "sketch.box")
      : undefined,
    shapeNeighbor: doesShelfCategoryContribute(baseRect, allRect, shapeRect)
      ? createShelfNeighbor(slot.slotId, "sketch.shape")
      : undefined,
    motionKinds: hasTravel ? ["travel"] : [],
    motionNeighbor: hasTravel
      ? createShelfNeighbor(slot.slotId, "motion.travel.easing")
      : undefined,
  });
}

function _clearOneShelfSlot(
  slot: Readonly<TextSlot>,
  theme: ResolvedVideoTheme,
  obstacles: readonly ShelfObstacle[],
): TextSlot {
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  if (isBlankShelfSlot(slot)) {
    return {
      ...slot,
      availableBounds: getIntersectedStockBounds(baseRect, baseRect),
    };
  }
  const bands = getShelfSlotLineBands(slot);
  const allRect = clearShelfObstacleBands(bands, baseRect, obstacles);
  const diagnostic = _getSlotDiagnostic(
    slot,
    theme,
    obstacles,
    baseRect,
    allRect,
  );
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(allRect, allRect),
    ...(diagnostic ?? {}),
  };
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
  const obstacles = [
    ...getShelfStaticObstacles(input, metrics),
    ...timeline.flatMap((pose) => {
      return getShelfDynamicObstacles(input, pose, metrics);
    }),
  ];
  const topRails = _getTopRailSeeds(input).map((seed) => {
    return createShelfBaseSlot(seed, theme);
  });
  const bottomRails = _getBottomRailSeeds(input).map((seed) => {
    return createShelfBaseSlot(seed, theme);
  });
  const goodSlots = getShelfGoodBaseSlots({ input, theme, timeline });
  const orderSlot = input.showOrderSlip ? topRails.slice(0, 1) : [];
  const remainingTop = input.showOrderSlip ? topRails.slice(1) : topRails;
  return withStockTextClearance(
    [...orderSlot, ...goodSlots, ...remainingTop, ...bottomRails],
    getShelfClearanceRelations(input),
  ).map((slot) => {
    return _clearOneShelfSlot(slot, theme, obstacles);
  });
}
