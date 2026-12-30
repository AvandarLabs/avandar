import { CARBON_PLACES } from "../carbonPlaces.constants";
import { getCarbonAmountsFromInput } from "../getCarbonAmountsFromInput";
import type { Input } from "../CarbonStorageAccounting.schema";

type Point = { x: number; y: number };
/** A pipe from the valve, as wide as its share of the batch. */
type Pipe = { amount: number; width: number; points: Point[] };

const { air, inlet, valve, release, vessel } = CARBON_PLACES;
/** How far the pipe reaches into the vessel, through its wall. */
const INTO_VESSEL = 4;

/**
 * The two pipes that go on from the valve. Side by side they are as wide as
 * the inlet: the stored part keeps left and goes down, the released part turns
 * right and goes up to the air.
 */
export function getPipesFromInput(
  input: Readonly<Input>,
): Record<"retained" | "released", Pipe> {
  const { captured, released, retained } = getCarbonAmountsFromInput(input);
  const storedWidth = inlet.width * (retained / captured);
  const releasedWidth = inlet.width * (released / captured);
  const storedX = inlet.x - releasedWidth / 2;
  const releasedX = inlet.x + storedWidth / 2;
  return {
    retained: {
      amount: retained,
      width: storedWidth,
      points: [
        { x: storedX, y: valve.y },
        { x: storedX, y: vessel.y + INTO_VESSEL },
      ],
    },
    released: {
      amount: released,
      width: releasedWidth,
      points: [
        { x: releasedX, y: valve.y },
        { x: releasedX, y: release.turn },
        { x: release.riser, y: release.turn },
        { x: release.riser, y: air.y + air.height },
      ],
    },
  };
}
