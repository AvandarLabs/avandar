import { prop } from "@avandar/utils";
import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { AliquotEquationTerm } from "./AliquotEquationTerm";
import type { Input } from "./SpecimenAliquotBalance.schema";
import type { AliquotLayout } from "./useAliquotLayout";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  /** The center of each tube, the parent first. */
  tubeXs: readonly number[];
  /** The place and the size of its line. */
  type: AliquotLayout["equation"];
  opacity: number;
};

/** How far left of the parent's center the total ends, and its widest line. */
const TOTAL = { before: 28, width: 76 };

/**
 * The balance in the order of the tubes: the volume the parent started with
 * in the left margin, then what is left in it and in every child, each term
 * under its own tube. `SpecimenAliquotBalance` shows it once all is settled.
 */
export function AliquotEquation({
  input,
  tubeXs,
  type,
  opacity,
}: Readonly<Props>): ReactNode {
  const volumes = input.aliquots.map(prop("volume"));
  const remainder = volumes.reduce((left, volume) => {
    return left - volume;
  }, input.parent.volume);
  const terms = [remainder, ...volumes];
  // Letters only move closer in a label that could also take a second line.
  const text = { ...type, maxLines: 2 } as const;
  return (
    <g
      role="img"
      aria-label={`${input.parent.volume} = ${terms.join(" + ")}`}
      data-equation={terms.length}
      opacity={opacity}
    >
      <LabelInRoom
        {...text}
        text={`${input.parent.volume} =`}
        fit={{ slotId: "equation.total", fieldPath: ["parent", "volume"] }}
        x={tubeXs[0] - TOTAL.before}
        width={TOTAL.width}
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
