import { createVideoMotionScalesFromTokens } from "../../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { getMotionEasingProgressFromTheme } from "../../../primitives/getMotionEasingProgressFromTheme";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { Input } from "../RetailShelfReplenishment.schema";
import type {
  ShelfActorPose,
  ShelfFramePose,
  ShelfUnitPose,
} from "../RetailShelfReplenishmentTextGeometry";

type UnitIndices = {
  goodIndex: number;
  unitIndex: number;
  incomingIndex: number;
  selectedIndex: number;
};

type OrderSlipPose = Readonly<{ x: number; y: number; isMoving: boolean }>;
type ActorPair = Readonly<{
  retailer: ShelfActorPose;
  shopper: ShelfActorPose;
}>;

type UnitRampContext = Readonly<{
  frame: number;
  carrierX: number;
  carrierMoved: boolean;
  theme: ResolvedVideoTheme;
  scaleStagger: (frames: number) => number;
}>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getOrderSlipAtFrame(
  frame: number,
  theme: ResolvedVideoTheme,
): OrderSlipPose {
  const placement = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 28,
    authoredFrames: theme.semantic.motion.whip,
  });
  return {
    x: 620 + (590 - 620) * placement,
    y: 250 + (268 - 250) * placement,
    isMoving: placement !== 0,
  };
}

function _getUnitOwner(
  isIncoming: boolean,
  isSelected: boolean,
  load: number,
  purchase: number,
): ShelfUnitPose["owner"] {
  if (isSelected && purchase > 0) {
    return purchase === 1 ? "basket" : "shopper-hand";
  }
  if (isIncoming && load < 1) {
    return load === 0 ? "trolley" : "retailer-hand";
  }
  return "shelf";
}

function _getUnitRamps(
  indices: Readonly<UnitIndices>,
  context: UnitRampContext,
): { load: number; purchase: number } {
  const { frame, theme, scaleStagger } = context;
  const load = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 58 + indices.incomingIndex * scaleStagger(5),
    authoredFrames: 5,
  });
  const purchase = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 96 + indices.selectedIndex * scaleStagger(8),
    authoredFrames: theme.semantic.motion.whip,
  });
  return { load, purchase };
}

function _getUnitPoseAtFrame(
  input: Readonly<Input>,
  indices: Readonly<UnitIndices>,
  context: UnitRampContext,
): ShelfUnitPose {
  const { goodIndex, unitIndex, incomingIndex, selectedIndex } = indices;
  const good = input.goods[goodIndex];
  const shelfX = 180 + unitIndex * 56;
  const shelfY = 200 + goodIndex * 105;
  const trolleyX = 698 + (incomingIndex % 3) * 36 + context.carrierX;
  const trolleyY = 370 + Math.floor(incomingIndex / 3) * 36;
  const { load, purchase } = _getUnitRamps(indices, context);
  const isIncoming = unitIndex >= good.openingUnits;
  const isSelected = unitIndex < good.selectedUnits;
  const restockedX = isIncoming
    ? trolleyX + (shelfX - trolleyX) * load
    : shelfX;
  const restockedY = isIncoming
    ? trolleyY + (shelfY - trolleyY) * load - Math.sin(load * Math.PI) * 28
    : shelfY;
  const x = isSelected
    ? restockedX + (720 + selectedIndex * 40 - restockedX) * purchase
    : restockedX;
  const y = isSelected
    ? restockedY +
      (476 - restockedY) * purchase -
      Math.sin(purchase * Math.PI) * 24
    : restockedY;
  const isMoving =
    (isIncoming && (context.carrierMoved || load !== 0)) ||
    (isSelected && purchase !== 0);
  return {
    goodIndex,
    x,
    y,
    isMoving,
    owner: _getUnitOwner(isIncoming, isSelected, load, purchase),
  };
}

function _getOrderHandPosition(
  input: Readonly<Input>,
  frame: number,
  slip: Readonly<OrderSlipPose>,
  theme: ResolvedVideoTheme,
): { handX: number; handY: number; isMoving: boolean } {
  const gapIndex = input.goods.findIndex((good) => {
    return good.incomingUnits > 0;
  });
  const gapX = 192 + input.goods[gapIndex].openingUnits * 56;
  const gapY = 200 + gapIndex * 105;
  const reach = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 24,
    authoredFrames: theme.semantic.motion.press,
  });
  const release = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 36,
    authoredFrames: theme.semantic.motion.chip,
  });
  if (frame < 28) {
    return {
      handX: gapX + (626 - gapX) * reach,
      handY: gapY + (262 - gapY) * reach,
      isMoving: reach !== 0,
    };
  }
  if (frame <= 36) {
    return { handX: slip.x + 6, handY: slip.y + 12, isMoving: slip.isMoving };
  }
  return {
    handX: 596 + (626 - 596) * release,
    handY: 280 + (250 - 280) * release,
    isMoving: release !== 0,
  };
}

function _getActorsAtFrame(
  input: Readonly<Input>,
  frame: number,
  slip: Readonly<OrderSlipPose>,
  units: readonly ShelfUnitPose[],
  theme: ResolvedVideoTheme,
): ActorPair {
  const loading = units.find((unit) => {
    return unit.owner === "retailer-hand";
  });
  const selecting = units.find((unit) => {
    return unit.owner === "shopper-hand";
  });
  const orderHand = _getOrderHandPosition(input, frame, slip, theme);
  return {
    retailer: {
      x: 630,
      y: loading ? loading.y - 45 : 212,
      handX: loading ? loading.x + 12 : orderHand.handX,
      handY: loading ? loading.y : orderHand.handY,
      isMoving: loading ? loading.isMoving : orderHand.isMoving,
    },
    shopper: {
      x: selecting ? 630 : 860,
      y: selecting ? selecting.y - 42 : 478,
      handX: selecting ? selecting.x + 12 : 840,
      handY: selecting ? selecting.y : 470,
      isMoving: Boolean(selecting?.isMoving),
    },
  };
}

function _createUnitIndices(input: Readonly<Input>): UnitIndices[] {
  return input.goods.flatMap((good, goodIndex) => {
    const priorIncoming = input.goods
      .slice(0, goodIndex)
      .reduce((sum, item) => {
        return sum + item.incomingUnits;
      }, 0);
    const priorSelected = input.goods
      .slice(0, goodIndex)
      .reduce((sum, item) => {
        return sum + item.selectedUnits;
      }, 0);
    return Array.from(
      { length: good.openingUnits + good.incomingUnits },
      (_unused, unitIndex) => {
        return {
          goodIndex,
          unitIndex,
          incomingIndex: priorIncoming + unitIndex - good.openingUnits,
          selectedIndex: priorSelected + unitIndex,
        };
      },
    );
  });
}

function _getShelfQuantities(
  input: Readonly<Input>,
  units: readonly ShelfUnitPose[],
): number[] {
  return input.goods.map((_good, goodIndex) => {
    return units.filter((unit) => {
      return unit.goodIndex === goodIndex && unit.owner === "shelf";
    }).length;
  });
}

function _sampleShelfFrame(
  input: Readonly<Input>,
  unitIndices: readonly UnitIndices[],
  frame: number,
  theme: ResolvedVideoTheme,
  scaleStagger: (frames: number) => number,
): ShelfFramePose {
  const carrierProgress = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 38,
    authoredFrames: theme.semantic.motion.hero,
  });
  const carrierX = 100 * (1 - carrierProgress);
  const carrierMoved = carrierProgress !== 0;
  const slip = _getOrderSlipAtFrame(frame, theme);
  const unitContext: UnitRampContext = {
    frame,
    carrierX,
    carrierMoved,
    theme,
    scaleStagger,
  };
  const units = unitIndices.map((indices) => {
    return _getUnitPoseAtFrame(input, indices, unitContext);
  });
  const actors = _getActorsAtFrame(input, frame, slip, units, theme);
  return {
    frame,
    carrierX,
    carrierMoved,
    orderSlipX: slip.x,
    orderSlipY: slip.y,
    slipMoved: slip.isMoving,
    units,
    shelfQuantities: _getShelfQuantities(input, units),
    retailer: actors.retailer,
    shopper: actors.shopper,
  };
}

/** Samples carrier, order slip, unit, actor, and counts across 180 frames. */
export function getShelfTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ShelfFramePose[] {
  const { scaleStagger } = createVideoMotionScalesFromTokens(
    theme.semantic.motion,
  );
  const unitIndices = _createUnitIndices(input);
  return LOOP_FRAMES.map((frame) => {
    return _sampleShelfFrame(input, unitIndices, frame, theme, scaleStagger);
  });
}
