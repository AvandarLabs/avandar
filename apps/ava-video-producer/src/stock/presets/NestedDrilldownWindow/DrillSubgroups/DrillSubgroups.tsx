import { DrillHead } from "../DrillHead";
import { SubgroupBox } from "./SubgroupBox";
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

/** The chosen group's subgroups under the name of their dimension. */
export function DrillSubgroups({
  input,
  ...parts
}: Readonly<Props>): ReactNode {
  return (
    <>
      <DrillHead
        fit={{ slotId: "dimensions.1", fieldPath: ["dimensions", 1] }}
        text={input.dimensions[1]}
        row="dimension"
        opacity={parts.moment.group.heads}
        types={parts.types}
      />
      {parts.plan.subgroups.map((subgroup, index) => {
        return (
          <SubgroupBox
            key={subgroup.name}
            {...parts}
            {...{ subgroup, index }}
          />
        );
      })}
    </>
  );
}
