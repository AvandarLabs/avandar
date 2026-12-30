import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import {
  BASELINES,
  PATH_ROOMS,
  STAGE_X,
  WORD_BOTTOMS,
} from "../drillPlan/drillPlaces.constants";
import { PathLevel } from "./PathLevel";
import { usePathPlaces } from "./usePathPlaces";
import type { DrillMoment } from "../drillMoment/getDrillMoment";
import type { DrillTypes } from "../drillPlan/useDrillTypes";
import type { Input } from "../NestedDrilldownWindow.schema";
import type { ReactNode } from "react";

type Props = { input: Input; moment: DrillMoment; types: DrillTypes };

/**
 * The path from all records to the ones that are left. A level is there as
 * soon as its records are, and whole at once.
 */
export function DrillPath({
  input,
  moment: { group, subgroup },
  types,
}: Readonly<Props>): ReactNode {
  const places = usePathPlaces({ input, types });
  return (
    <g>
      <RoomyLabel
        fit={{ slotId: "labels.root", fieldPath: ["labels", "root"] }}
        text={input.labels.root}
        type={types.heads}
        x={STAGE_X.left}
        y={BASELINES.path}
        width={PATH_ROOMS.root}
        maxLines={2}
        bottom={WORD_BOTTOMS.path}
      />
      {input.selectionPath.flatMap((value, index) => {
        const { isCommitted } = index === 0 ? group : subgroup;
        return isCommitted
          ? [
              <PathLevel
                key={index === 0 ? "group" : "subgroup"}
                {...{ value, index, types }}
                place={places[index]}
              />,
            ]
          : [];
      })}
    </g>
  );
}
