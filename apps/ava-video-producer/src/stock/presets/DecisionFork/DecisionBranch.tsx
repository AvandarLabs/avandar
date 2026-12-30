import { DecisionCondition } from "./DecisionCondition/DecisionCondition";
import { DecisionGate } from "./DecisionGate";
import { DecisionOutcome } from "./DecisionOutcome/DecisionOutcome";
import type { DecisionForkInput } from "./DecisionFork.schema";
import type { ReactNode } from "react";

/** Shared branch context for private decision geometry components. */
export type Props = {
  branch: DecisionForkInput["branches"][number];
  x: number;
  railX: number;
  frame: number;
  index: number;
  accent: string;
  isSelected: boolean;
  showUnchosenOutcomes: boolean;
};

/**
 * One labeled alternative's cards and gate. Its rail and the accent trace
 * paint earlier, in `DecisionBranches`, so every rail sits under every
 * card and no later rail can cover the chosen trace.
 */
export function DecisionBranch(props: Readonly<Props>): ReactNode {
  const { branch, isSelected } = props;
  return (
    <g data-branch={branch.id} data-selected={isSelected}>
      <DecisionCondition {...props} />
      <DecisionGate {...props} />
      <DecisionOutcome {...props} />
    </g>
  );
}
