import { DrillBox } from "../DrillBox";
import { DRILL_CUES } from "../drillMoment/drillCues.constants";
import { getMovedBox } from "../drillPlan/getMovedBox";
import type { DrillMoment } from "../drillMoment/getDrillMoment";
import type { DrillPaints } from "../drillPaints/useDrillPaints";
import type { DrillPlan, PlanColumn } from "../drillPlan/drillPlan.types";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  group: PlanColumn;
  plan: DrillPlan;
  moment: DrillMoment;
  paints: DrillPaints;
};

/**
 * The compartment of a group. The chosen one becomes the first window: it is
 * marked where it stands and opens once the others have left. When the second
 * window is marked, this one steps back.
 */
export function GroupBody({
  frame,
  group: { name, isChosen, box },
  plan,
  moment: { group: step, subgroup },
  paints,
}: Readonly<Props>): ReactNode {
  if (!isChosen) {
    return step.gone < 1 ? (
      <DrillBox
        {...{ box, paints }}
        on="ground"
        marked={0}
        fill={paints.surface}
        opacity={1 - step.gone}
      />
    ) : null;
  }
  return (
    <DrillBox
      data-first-selection={frame < DRILL_CUES.group.mark ? undefined : name}
      box={getMovedBox({ from: box, to: plan.window, step })}
      paints={paints}
      on="ground"
      marked={step.marked * (1 - subgroup.marked)}
      isWindow
      fill={paints.surface}
    />
  );
}
