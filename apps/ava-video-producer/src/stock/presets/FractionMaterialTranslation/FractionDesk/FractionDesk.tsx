import { Motion } from "../../../../motion";
import { FractionMaterial } from "../FractionMaterial/FractionMaterial";
import { FRACTION_PLACES } from "../fractionPlaces.constants";
import { DeskLabels } from "./DeskLabels";
import { DeskLearner } from "./DeskLearner";
import { DeskTable } from "./DeskTable";
import { PartMarks } from "./PartMarks";
import type { Input } from "../FractionMaterialTranslation.schema";
import type { FractionState } from "../useFractionState";
import type { FractionType } from "../useFractionType";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  accent: string;
  index: number;
  input: Input;
  state: FractionState;
  /** How far the desk has come to the shared table. */
  gathered: number;
  hasMarks: boolean;
  type: FractionType;
};

const { desks, shared } = FRACTION_PLACES;

/**
 * One learner and their desk. The desk, the material on it and the words
 * under it move as one, and the learner stays.
 */
export function FractionDesk({
  frame,
  accent,
  index,
  input,
  state,
  gathered,
  hasMarks,
  type,
}: Readonly<Props>): ReactNode {
  const { fraction, representations } = input;
  const { id, learnerLabel, material } = representations[index];
  const count = representations.length === 2 ? 2 : 3;
  const homeX = desks.x[count][index];
  const x = Motion.mix({
    t: gathered,
    from: homeX,
    to: shared.x[count][index],
  });
  const y = Motion.mix({ t: gathered, from: desks.y, to: shared.y });
  return (
    <>
      <DeskLearner
        {...{ accent, id, index, material, state }}
        denominator={fraction.denominator}
        deskX={homeX}
        name={learnerLabel}
        type={type.label}
      />
      <g data-work-surface={id} transform={`translate(${x} ${y})`}>
        <DeskTable {...{ id }} />
        <FractionMaterial {...{ accent, fraction, id, material, state }} />
        {hasMarks ? (
          <PartMarks {...{ frame, accent, fraction, id }} />
        ) : undefined}
      </g>
      <DeskLabels {...{ frame, index, input, type, x, y }} />
    </>
  );
}
