import { NumberTag } from "./NumberTag";
import { PERSON_TAG_X } from "./rosterPlaces.constants";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  slotNumber: number;
  /** The person's position in the input. */
  index: number;
  y: number;
  opacity: number;
  accent: string;
};

/** The number of the slot that a person has, right before their figure. */
export function PersonTag({
  slotId,
  slotNumber,
  index,
  y,
  opacity,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g data-booking={slotId} opacity={opacity}>
      <NumberTag
        {...{ y, accent }}
        number={slotNumber}
        x={PERSON_TAG_X}
        fit={{
          slotId: `people.${index}.tag`,
          fieldPath: ["people", index, "slotId"],
        }}
      />
    </g>
  );
}
