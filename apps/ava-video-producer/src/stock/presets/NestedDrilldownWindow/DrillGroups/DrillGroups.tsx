import { DrillHead } from "../DrillHead";
import { GroupBody } from "./GroupBody";
import { GroupHead } from "./GroupHead";
import type { DrillMoment } from "../drillMoment/getDrillMoment";
import type { DrillPaints } from "../drillPaints/useDrillPaints";
import type { DrillPlan } from "../drillPlan/drillPlan.types";
import type { DrillTypes } from "../drillPlan/useDrillTypes";
import type { Input } from "../NestedDrilldownWindow.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  plan: DrillPlan;
  moment: DrillMoment;
  paints: DrillPaints;
  types: DrillTypes;
};

/** The groups of the first dimension, and what they turn into. */
export function DrillGroups({
  input,
  types,
  ...parts
}: Readonly<Props>): ReactNode {
  const { plan, moment, paints } = parts;
  const { across, heads } = moment.group;
  const { labels, dimensions, retainContext } = input;
  return (
    <>
      <DrillHead
        fit={{ slotId: "dimensions.0", fieldPath: ["dimensions", 0] }}
        text={dimensions[0]}
        row="row"
        opacity={1 - across}
        types={types}
      />
      <DrillHead
        fit={{ slotId: "labels.context", fieldPath: ["labels", "context"] }}
        text={labels.context}
        row="row"
        opacity={retainContext ? heads : 0}
        types={types}
      />
      {plan.groups.map((group, index) => {
        return (
          <g key={group.name}>
            <GroupBody {...parts} group={group} />
            <GroupHead
              {...{ group, index, retainContext, paints, types }}
              step={moment.group}
            />
          </g>
        );
      })}
      <DrillHead
        fit={{ slotId: "labels.detail", fieldPath: ["labels", "detail"] }}
        text={labels.detail}
        row="detail"
        opacity={heads}
        types={types}
      />
    </>
  );
}
