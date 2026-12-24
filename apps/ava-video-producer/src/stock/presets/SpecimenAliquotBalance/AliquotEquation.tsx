import { FitText } from "../../primitives/FitText/FitText";
import { AliquotEquationTerm } from "./AliquotEquationTerm";
import type { Input } from "./SpecimenAliquotBalance.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  /** The center of each tube, the parent first. */
  tubeXs: readonly number[];
  y: number;
  opacity: number;
};

/** How far left of the parent's center the total ends. */
const TOTAL_GAP = 28;

/**
 * The balance in the order of the tubes: the volume the parent started with
 * in the left margin, then what is left in it and in every child, each term
 * under its own tube. `SpecimenAliquotBalance` shows it once all is settled.
 */
export function AliquotEquation({
  input,
  tubeXs,
  y,
  opacity,
}: Readonly<Props>): ReactNode {
  const volumes = input.aliquots.map(({ volume }) => {
    return volume;
  });
  const remainder = volumes.reduce((left, volume) => {
    return left - volume;
  }, input.parent.volume);
  const terms = [remainder, ...volumes];
  const text = { y, fontSize: 20, maxLines: 1 } as const;
  return (
    <g
      role="img"
      aria-label={`${input.parent.volume} = ${terms.join(" + ")}`}
      data-equation={terms.length}
      opacity={opacity}
    >
      <FitText
        {...text}
        text={`${input.parent.volume} =`}
        fit={{ slotId: "equation.total", fieldPath: ["parent", "volume"] }}
        x={tubeXs[0] - TOTAL_GAP}
        width={80}
        anchor="end"
      />
      {terms.map((term, index) => {
        return (
          <AliquotEquationTerm
            key={index === 0 ? input.parent.id : input.aliquots[index - 1].id}
            {...{ term, index, tubeXs, text }}
          />
        );
      })}
    </g>
  );
}
