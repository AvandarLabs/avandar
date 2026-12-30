import { SeedBand } from "../SeedMaterial/SeedBand";
import type { getSeedBalancesFromInput } from "../getSeedBalancesFromInput";
import type { ReactNode } from "react";

type Props = {
  balances: ReturnType<typeof getSeedBalancesFromInput>;
  x: number;
  y: number;
  width: number;
  height: number;
};

/** The kept seed as one bar of three parts, each as wide as its share. */
export function SplitBarParts({
  balances: { reserve, remaining, sown, loss },
  x,
  width,
  ...bar
}: Readonly<Props>): ReactNode {
  return [
    { place: "stored" as const, amount: remaining, before: 0 },
    { place: "sown" as const, amount: sown, before: remaining },
    { place: "lost" as const, amount: loss, before: remaining + sown },
  ].map(({ place, amount, before }) => {
    return (
      <SeedBand
        key={place}
        {...{ ...bar, place }}
        x={x + (before / reserve) * width}
        width={(amount / reserve) * width}
        marks={{ "data-split-share": place }}
      />
    );
  });
}
