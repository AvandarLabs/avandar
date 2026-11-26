import { GisCheckedLabel } from "./GisCheckedLabel";
import type { Input } from "./GisLayerIntersectionTally.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  selectedQuantity: number;
  totalQuantity: number;
};

/** Authored tally labels occupy checked slots revealed at frame 108. */
export function GisTally({
  input,
  frame,
  selectedQuantity,
  totalQuantity,
}: Readonly<Props>): ReactNode {
  const slotIds = [
    "copy.selected",
    "copy.total",
    "tally.ratio",
    `copy.${input.measure}`,
  ];
  return (
    <g
      opacity={frame >= 108 ? 1 : 0}
      data-selected-quantity={selectedQuantity}
      data-total-quantity={totalQuantity}
    >
      {slotIds.map((slotId) => {
        return <GisCheckedLabel key={slotId} slotId={slotId} />;
      })}
    </g>
  );
}
