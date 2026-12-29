import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { ALIQUOT_COLUMNS } from "./useAliquotTypes";
import type { ComponentProps, ReactNode } from "react";

type Props = {
  term: number;
  /** 0 for what is left in the parent, then the children in order. */
  index: number;
  /** The center of each tube, the parent first. */
  tubeXs: readonly number[];
  /** What all parts of the equation share. */
  text: Pick<
    ComponentProps<typeof LabelInRoom>,
    "y" | "bottom" | "fontSize" | "maxLines"
  >;
};

/** One term of `AliquotEquation` under its tube, after its plus sign. */
export function AliquotEquationTerm({
  term,
  index,
  tubeXs,
  text,
}: Readonly<Props>): ReactNode {
  const fieldPath =
    index === 0 ? ["parent", "volume"] : ["aliquots", index - 1, "volume"];
  return (
    <g>
      {index === 0 ? undefined : (
        <LabelInRoom
          {...text}
          text="+"
          fit={{ slotId: `equation.plus.${index}`, fieldPath }}
          x={(tubeXs[index - 1] + tubeXs[index]) / 2}
          width={40}
          anchor="middle"
        />
      )}
      <LabelInRoom
        {...text}
        text={String(term)}
        fit={{ slotId: `equation.term.${index}`, fieldPath }}
        x={tubeXs[index]}
        width={ALIQUOT_COLUMNS.equation.width}
        anchor="middle"
      />
    </g>
  );
}
