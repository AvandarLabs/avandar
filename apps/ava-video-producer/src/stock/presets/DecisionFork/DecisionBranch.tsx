import { BaseRail } from "./BaseRail";
import { DecisionCondition } from "./DecisionCondition/DecisionCondition";
import { DecisionGate } from "./DecisionGate";
import { DecisionOutcome } from "./DecisionOutcome/DecisionOutcome";
import { SelectedTrace } from "./SelectedTrace";
import type { DecisionForkInput } from "./DecisionFork.schema";
import type { DecisionRoutePoint } from "./DecisionRoute/DecisionRoute";
import type { ReactNode } from "react";

/** Shared branch context for private decision geometry components. */
export type Props = {
  branch: DecisionForkInput["branches"][number];
  x: number;
  railX: number;
  routePoints: readonly DecisionRoutePoint[];
  frame: number;
  index: number;
  accent: string;
  isSelected: boolean;
  showUnchosenOutcomes: boolean;
};

/** One labeled alternative closes its gate unless it is the authored choice. */
export function DecisionBranch(props: Readonly<Props>): ReactNode {
  const { branch, routePoints, frame, accent, isSelected } = props;
  return (
    <g data-branch={branch.id} data-selected={isSelected}>
      <BaseRail
        branchId={branch.id}
        routePoints={routePoints}
        frame={frame}
        isSelected={isSelected}
      />
      {isSelected ? (
        <SelectedTrace
          routePoints={routePoints}
          frame={frame}
          accent={accent}
        />
      ) : null}
      <DecisionCondition {...props} />
      <DecisionGate {...props} />
      <DecisionOutcome {...props} />
    </g>
  );
}
