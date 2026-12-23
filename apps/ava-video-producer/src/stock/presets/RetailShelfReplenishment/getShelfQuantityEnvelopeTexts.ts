import { getCachedTextCalculation } from "../../../textMetrics/getCachedTextCalculation";
import { makeVideoMotionFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getShelfQuantitiesFromUnits } from "./getShelfQuantitiesFromUnits";
import { getShelfUnitsFromInputAndFrame } from "./getShelfUnitsFromInputAndFrame";
import { retailShelfReplenishmentContract } from "./RetailShelfReplenishment.contract";
import type { Input } from "./RetailShelfReplenishment.schema";

type Options = {
  input: Input;
  motionTokens: Parameters<typeof makeVideoMotionFromTokens>[0];
};

function _getQuantityStates({
  input,
  motionTokens,
}: Readonly<Options>): string[][] {
  const motion = makeVideoMotionFromTokens(motionTokens);
  const states = input.goods.map(() => {
    return new Set<string>();
  });
  const frames = Array.from(
    { length: retailShelfReplenishmentContract.loopFrames },
    (_, frame) => {
      return frame;
    },
  );
  frames.forEach((frame) => {
    const units = getShelfUnitsFromInputAndFrame({ input, frame, motion });
    getShelfQuantitiesFromUnits(input.goods, units).forEach(
      (quantity, index) => {
        states[index].add(String(quantity));
      },
    );
  });
  return states.map((counts) => {
    return [...counts];
  });
}

/** Lists the shelf label values painted over the themed stock animation. */
export function getShelfQuantityEnvelopeTexts(
  options: Readonly<Options>,
): string[][] {
  const { input, motionTokens } = options;
  const quantities = input.goods.map(
    ({ openingUnits, incomingUnits, selectedUnits }) => {
      return { openingUnits, incomingUnits, selectedUnits };
    },
  );
  const result = getCachedTextCalculation({
    namespace: "retail-shelf-quantity-envelope",
    input: { motionTokens, quantities },
    calculate: () => {
      return { ok: true, value: _getQuantityStates(options) };
    },
  });
  if (!result.ok) {
    throw new Error("Could not measure the shelf quantity envelope.");
  }
  return result.value;
}
