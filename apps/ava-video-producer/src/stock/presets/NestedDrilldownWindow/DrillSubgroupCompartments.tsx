import { DrillSubgroupCompartment } from "./DrillSubgroupCompartment";
import type { ReactNode } from "react";

type Props = { groups: string[]; progress: number };

/** Exact second-dimension values label the temporary subgroup compartments. */
export function DrillSubgroupCompartments({
  groups,
  progress,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {progress < 1
        ? groups.map((group, index) => {
            return (
              <DrillSubgroupCompartment
                key={group}
                group={group}
                index={index}
                opacity={1 - progress}
              />
            );
          })
        : undefined}
    </g>
  );
}
