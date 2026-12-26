import { HomeTotal } from "./HomeTotal";
import { LAYER_CUES } from "./layerCues.constants";
import type { Home } from "./getHomesFromInput";
import type { Input } from "./GisLayerIntersectionTally.schema";
import type { ReactNode } from "react";

type Props = { homes: readonly Home[]; frame: number; input: Input };

function _getSum(homes: readonly Home[]): number {
  return homes.reduce((sum, { amount }) => {
    return sum + amount;
  }, 0);
}

/** What the chosen homes add up to, beside all the homes there are. */
export function HomeTotals({
  homes,
  frame,
  input: { copy, measure },
}: Readonly<Props>): ReactNode {
  const chosen = homes.filter(({ isChosen }) => {
    return isChosen;
  });
  const counts = { selected: _getSum(chosen), total: _getSum(homes) };
  return frame < LAYER_CUES.totals ? undefined : (
    <g
      data-selected-quantity={counts.selected}
      data-total-quantity={counts.total}
    >
      {(["selected", "total"] as const).map((field, index) => {
        return (
          <HomeTotal
            key={field}
            {...{ copy, field, measure }}
            numHomes={counts[field]}
            x={40 + index * 460}
          />
        );
      })}
    </g>
  );
}
