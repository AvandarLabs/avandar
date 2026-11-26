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

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _getOrderSlipAtFrame(
  frame: number,
  theme: ResolvedVideoTheme,
): { x: number; y: number } {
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
  };
}

function _getUnitPoseAtFrame(
  input: Readonly<Input>,
  indices: Readonly<UnitIndices>,
  frame: number,
  carrierX: number,
  theme: ResolvedVideoTheme,
  scaleStagger: (frames: number) => number,
): ShelfUnitPose {
  const { goodIndex, unitIndex, incomingIndex, selectedIndex } = indices;
  const good = input.goods[goodIndex];
  const shelfX = 180 + unitIndex * 56;
  const shelfY = 200 + goodIndex * 105;
  const trolleyX = 698 + (incomingIndex % 3) * 36 + carrierX;
  const trolleyY = 370 + Math.floor(incomingIndex / 3) * 36;
  const load = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 58 + incomingIndex * scaleStagger(5),
    authoredFrames: 5,
  });
  const purchase = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 96 + selectedIndex * scaleStagger(8),
    authoredFrames: theme.semantic.motion.whip,
  });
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
  const owner: ShelfUnitPose["owner"] =
    isSelected && purchase > 0
      ? purchase === 1
        ? "basket"
        : "shopper-hand"
      : isIncoming && load < 1
        ? load === 0
          ? "trolley"
          : "retailer-hand"
        : "shelf";
  return { goodIndex, x, y, owner };
}

function _getActorsAtFrame(
  input: Readonly<Input>,
  frame: number,
  slip: Readonly<{ x: number; y: number }>,
  units: readonly ShelfUnitPose[],
  theme: ResolvedVideoTheme,
): { retailer: ShelfActorPose; shopper: ShelfActorPose } {
  const loading = units.find((unit) => {
    return unit.owner === "retailer-hand";
  });
  const selecting = units.find((unit) => {
    return unit.owner === "shopper-hand";
  });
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
  const orderHandX =
    frame < 28
      ? gapX + (626 - gapX) * reach
      : frame <= 36
        ? slip.x + 6
        : 596 + (626 - 596) * release;
  const orderHandY =
    frame < 28
      ? gapY + (262 - gapY) * reach
      : frame <= 36
        ? slip.y + 12
        : 280 + (250 - 280) * release;
  return {
    retailer: {
      x: 630,
      y: loading ? loading.y - 45 : 212,
      handX: loading ? loading.x + 12 : orderHandX,
      handY: loading ? loading.y : orderHandY,
    },
    shopper: {
      x: selecting ? 630 : 860,
      y: selecting ? selecting.y - 42 : 478,
      handX: selecting ? selecting.x + 12 : 840,
      handY: selecting ? selecting.y : 470,
    },
  };
}

function _buildUnitIndices(input: Readonly<Input>): UnitIndices[] {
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

/** Samples carrier, order slip, unit, actor, and counts across 180 frames. */
export function getShelfTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ShelfFramePose[] {
  const { scaleStagger } = createVideoMotionScalesFromTokens(
    theme.semantic.motion,
  );
  const unitIndices = _buildUnitIndices(input);
  return LOOP_FRAMES.map((frame) => {
    const carrierX =
      100 *
      (1 -
        getMotionEasingProgressFromTheme({
          theme,
          kind: "travel",
          frame,
          startFrame: 38,
          authoredFrames: theme.semantic.motion.hero,
        }));
    const slip = _getOrderSlipAtFrame(frame, theme);
    const units = unitIndices.map((indices) => {
      return _getUnitPoseAtFrame(
        input,
        indices,
        frame,
        carrierX,
        theme,
        scaleStagger,
      );
    });
    const shelfQuantities = input.goods.map((_good, goodIndex) => {
      return units.filter((unit) => {
        return unit.goodIndex === goodIndex && unit.owner === "shelf";
      }).length;
    });
    const { retailer, shopper } = _getActorsAtFrame(
      input,
      frame,
      slip,
      units,
      theme,
    );
    return {
      frame,
      carrierX,
      orderSlipX: slip.x,
      orderSlipY: slip.y,
      units,
      shelfQuantities,
      retailer,
      shopper,
    };
  });
}
