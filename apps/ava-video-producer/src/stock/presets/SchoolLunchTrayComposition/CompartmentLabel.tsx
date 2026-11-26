import { LunchCheckedLabel } from "./LunchCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  learnerIndex: number;
  index: number;
  showNames: boolean;
};
/** Compartment Label for the authored scene. */
export function CompartmentLabel({
  learnerIndex,
  index,
  showNames,
}: Readonly<Props>): ReactNode {
  return showNames ? (
    <LunchCheckedLabel
      slotId={`trays.${learnerIndex}.compartments.${index}.label`}
      x={-34}
      y={14}
    />
  ) : (
    <LunchCheckedLabel
      slotId={`trays.${learnerIndex}.compartments.${index}.index`}
      x={10}
      y={39}
    />
  );
}
