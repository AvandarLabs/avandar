import { DrillBox } from "../DrillBox";
import { DRILL_CUES } from "../drillMoment/drillCues.constants";
import { SUBGROUP_Y, WORD_INSET } from "../drillPlan/drillPlaces.constants";
import { getMovedBox } from "../drillPlan/getMovedBox";
import { GroupName } from "../GroupName/GroupName";
import type { DrillMoment } from "../drillMoment/getDrillMoment";
import type { DrillPaints } from "../drillPaints/useDrillPaints";
import type { DrillPlan, PlanColumn } from "../drillPlan/drillPlan.types";
import type { DrillTypes } from "../drillPlan/useDrillTypes";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  subgroup: PlanColumn;
  index: number;
  plan: DrillPlan;
  moment: DrillMoment;
  paints: DrillPaints;
  types: DrillTypes;
};

/**
 * A subgroup's box and its head. The chosen one becomes the second window.
 * Its head hands its name on: it has left when the cards tell it themselves.
 */
export function SubgroupBox({
  frame,
  subgroup: { name, isChosen, box: column },
  index,
  plan,
  moment: { group, subgroup: step },
  paints,
  types,
}: Readonly<Props>): ReactNode {
  const opacity = group.heads * (isChosen ? 1 : 1 - step.gone);
  const isMarked = isChosen && frame >= DRILL_CUES.subgroup.mark;
  const box = isChosen
    ? getMovedBox({ from: column, to: plan.innerWindow, step })
    : column;
  const headOpacity = isChosen ? 1 - step.heads : 1;
  return opacity > 0 ? (
    <g data-subgroup={name} opacity={opacity}>
      <DrillBox
        data-second-selection={isMarked ? name : undefined}
        {...{ box, paints }}
        on="surface"
        marked={isChosen ? step.marked : 0}
        isWindow
      />
      {headOpacity > 0 ? (
        <g opacity={headOpacity}>
          <GroupName
            text={name}
            x={box.x + WORD_INSET}
            y={SUBGROUP_Y.baseline}
            width={column.width - 2 * WORD_INSET}
            type={types.groups}
            slotId={`subgroups.${index}.label`}
            fieldPath={["records"]}
            box={box}
            color={paints.ink}
          />
        </g>
      ) : null}
    </g>
  ) : null;
}
