import { GisCheckedLabel } from "./GisCheckedLabel";
import type { Input } from "./GisLayerIntersectionTally.schema";
import type { ReactNode } from "react";

type Props = { household: Input["households"][number]; index: number };

/** Household Caption for the authored scene. */
export function HouseholdCaption({
  household,
  index,
}: Readonly<Props>): ReactNode {
  return (
    <g data-household-caption={household.id}>
      <GisCheckedLabel slotId={`households.${index}.index`} />
      <GisCheckedLabel slotId={`households.${index}.label`} />
    </g>
  );
}
