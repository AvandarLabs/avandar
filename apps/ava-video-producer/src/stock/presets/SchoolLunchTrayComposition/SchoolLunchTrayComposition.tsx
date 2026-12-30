import { LunchLabels } from "./LunchLabels";
import { LunchPlan } from "./LunchPlan";
import { LunchTally } from "./LunchTally";
import { LunchTray } from "./LunchTray/LunchTray";
import { useLunchState } from "./useLunchState";
import { useLunchType } from "./useLunchType";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./SchoolLunchTrayComposition.schema";
import type { ReactNode } from "react";

/** Inputs for SchoolLunchTrayComposition. */
type Props = GraphicProps & { input: Input };

/**
 * What was planned against what is on each tray: every component comes to the
 * trays that get it, and a slot that stays empty stays in sight.
 */
export function SchoolLunchTrayComposition({
  frame,
  accent,
  input,
}: Readonly<Props>): ReactNode {
  const numComponents = input.plannedComponents.length;
  const state = useLunchState({ frame, numComponents });
  const type = useLunchType(input);
  return (
    <g>
      <LunchLabels {...{ input, type }} />
      <LunchPlan {...{ accent, input, type }} servings={state.servings} />
      {input.learners.map(({ id }, index) => {
        return (
          <LunchTray key={id} {...{ accent, index, input, state, type }} />
        );
      })}
      {state.isTallyShown ? (
        <LunchTally {...{ accent, input, type }} />
      ) : undefined}
    </g>
  );
}
