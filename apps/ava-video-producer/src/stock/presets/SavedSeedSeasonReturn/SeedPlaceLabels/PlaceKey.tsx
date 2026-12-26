import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { SeedBand } from "../SeedMaterial/SeedBand";
import type { SeedPlace } from "../getSeedTransfersFromBalances";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  place: SeedPlace;
  x: number;
  /** Its middle. */
  y: number;
  hasSeed: boolean;
};

/** The side of the key. */
const SIZE = 12;
/** The heaviest outline that leaves an empty key open. */
const HEAVIEST = 2;

/** The look of the seed in a place, beside its name. Empty without seed. */
export function PlaceKey({
  accent,
  place,
  x,
  y,
  hasSeed,
}: Readonly<Props>): ReactNode {
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const strokeWidth = Math.min(useCappedStroke("hairline"), HEAVIEST);
  const top = y - SIZE / 2;
  return hasSeed ? (
    <SeedBand
      {...{ place, x }}
      y={top}
      width={SIZE}
      height={SIZE}
      marks={{ "data-place-swatch": place }}
    />
  ) : (
    <SteadyRect
      data-place-swatch={place}
      x={x + strokeWidth / 2}
      y={top + strokeWidth / 2}
      width={SIZE - strokeWidth}
      height={SIZE - strokeWidth}
      fill="none"
      stroke={quiet}
      strokeWidth={strokeWidth}
    />
  );
}
