import { DrillBox } from "../DrillBox";
import { getMixedColor } from "../drillPaints/getMixedColor";
import { HEAD_ROW, WORD_INSET } from "../drillPlan/drillPlaces.constants";
import { GroupName } from "../GroupName/GroupName";
import type { DrillStep } from "../drillMoment/getDrillMoment";
import type { DrillPaints } from "../drillPaints/useDrillPaints";
import type { PlanColumn } from "../drillPlan/drillPlan.types";
import type { DrillTypes } from "../drillPlan/useDrillTypes";
import type { ReactNode } from "react";

type Props = {
  group: PlanColumn;
  index: number;
  step: DrillStep;
  retainContext: boolean;
  paints: DrillPaints;
  types: DrillTypes;
};

/**
 * The head over a group's compartment. It never moves. After the choice it
 * stays as context, where the chosen group is marked and the others step
 * back, or it leaves: the others with their records, the chosen one just
 * before the path names it.
 */
export function GroupHead({
  group: { name, isChosen, box: column },
  index,
  step,
  retainContext,
  paints,
  types,
}: Readonly<Props>): ReactNode {
  const leaving = isChosen ? step.heads : step.gone;
  const opacity = retainContext ? 1 : 1 - leaving;
  const box = { ...column, y: HEAD_ROW.y, height: HEAD_ROW.height };
  return opacity > 0 ? (
    <g
      opacity={opacity}
      data-parent-group={name}
      data-parent-context={retainContext && step.isCommitted ? name : undefined}
    >
      <DrillBox
        {...{ box, paints }}
        on="ground"
        marked={isChosen ? step.marked : 0}
        fill={paints.surface}
      />
      <GroupName
        text={name}
        x={box.x + WORD_INSET}
        y={HEAD_ROW.baseline}
        width={box.width - 2 * WORD_INSET}
        type={types.groups}
        slotId={`parentGroups.${index}.label`}
        fieldPath={["records"]}
        box={box}
        color={getMixedColor({
          from: paints.ink,
          to: paints.quietInk,
          share: isChosen ? 0 : step.gone,
        })}
      />
    </g>
  ) : null;
}
