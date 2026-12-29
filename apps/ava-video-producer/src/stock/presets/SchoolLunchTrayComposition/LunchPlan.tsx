import { PlanRow } from "./PlanRow";
import type { Input } from "./SchoolLunchTrayComposition.schema";
import type { Serving } from "./useLunchState";
import type { LunchType } from "./useLunchType";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  input: Input;
  servings: readonly Serving[];
  type: LunchType;
};

/** What belongs on every tray, as symbol and word. */
export function LunchPlan({
  accent,
  input: { plannedComponents, showComponentNames },
  servings,
  type,
}: Readonly<Props>): ReactNode {
  return plannedComponents.map((component, index) => {
    return (
      <PlanRow
        key={component.id}
        {...{ accent, component, index }}
        type={type.word}
        isNumbered={!showComponentNames}
        isServing={servings[index].isUnderway}
      />
    );
  });
}
