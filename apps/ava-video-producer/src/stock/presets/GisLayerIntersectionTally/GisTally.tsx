import {
  GisCaptionSlots,
  type GisCaptionSlot,
} from "./GisCaptionSlots/GisCaptionSlots";
import type { Input } from "./GisLayerIntersectionTally.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  selectedQuantity: number;
  totalQuantity: number;
};
/**
 * Authored labels occupy fixed slots with complete text at every accepted
 * bound.
 */
export function GisTally({
  input,
  frame,
  selectedQuantity,
  totalQuantity,
}: Readonly<Props>): ReactNode {
  const slots = _getTallySlots(input, selectedQuantity, totalQuantity);
  return (
    <g
      opacity={frame >= 108 ? 1 : 0}
      data-selected-quantity={selectedQuantity}
      data-total-quantity={totalQuantity}
    >
      <GisCaptionSlots slots={slots} />
    </g>
  );
}

function _getTallySlots(
  input: Readonly<Input>,
  selectedQuantity: number,
  totalQuantity: number,
): GisCaptionSlot[] {
  return [
    [
      input.copy.selected,
      40,
      488,
      240,
      12,
      4,
      { slotId: "copy.selected", fieldPath: ["copy", "selected"] },
    ],
    [
      input.copy.total,
      300,
      488,
      240,
      12,
      4,
      { slotId: "copy.total", fieldPath: ["copy", "total"] },
    ],
    [
      `${selectedQuantity} / ${totalQuantity}`,
      40,
      574,
      160,
      24,
      1,
      { slotId: "tally.fraction", fieldPath: ["households"] },
    ],
    [
      input.copy[input.measure],
      220,
      556,
      320,
      14,
      3,
      { slotId: `copy.${input.measure}`, fieldPath: ["copy", input.measure] },
    ],
  ];
}
