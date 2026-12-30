import { getAmountText } from "../SeedLabel/getAmountText";
import { RisingLabel } from "../SeedLabel/RisingLabel";
import { useRisingType } from "../SeedLabel/useRisingType";
import { SEED_PLACES } from "../seedPlaces.constants";
import type { Point } from "../useSeedScene/getCarryPoint";
import type { ReactNode } from "react";

type Props = {
  hundredths: number;
  unit: string;
  /** The hand on the seed. */
  hand: Point;
};

/** Between the arm and what stands over the next place. */
const ROOM = { width: 88, maxLines: 5, height: 90 };
const GAP = { x: 12, y: 8 };
/** The last baseline stays over the walls of the jar. */
const LOWEST = SEED_PLACES.jar.top - 9;

/** The amount that is on its way, beside the hand that carries it. */
export function CarriedAmount({
  hundredths,
  unit,
  hand,
}: Readonly<Props>): ReactNode {
  const label = { text: getAmountText({ hundredths, unit }), room: ROOM };
  const { type } = useRisingType({ ...label, step: "md" });
  return (
    <RisingLabel
      {...{ ...label, type }}
      x={hand.x + GAP.x}
      baseline={Math.min(hand.y - GAP.y, LOWEST)}
      fit={{ slotId: "amounts.carried", fieldPath: ["crop", "unitLabel"] }}
    />
  );
}
