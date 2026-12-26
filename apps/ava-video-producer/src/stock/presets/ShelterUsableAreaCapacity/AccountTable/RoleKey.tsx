import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { TABLE } from "../shelterPlaces.constants";
import { Figure } from "./Figure";
import { FLOOR_ROLES } from "./roles.constants";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { AreaPaint, FloorRole } from "../useShelterPaints";
import type { ReactNode } from "react";

type Props = {
  role: FloorRole;
  middle: number;
  fontSize: FitTextSize;
  paint: AreaPaint;
};

const { x, width, height } = TABLE.key;

/** A small tile with the look and the number of a role on the plan. */
export function RoleKey({
  role,
  middle,
  fontSize,
  paint: { fill, line, ink },
}: Readonly<Props>): ReactNode {
  const strokeWidth = useCappedStroke("hairline");
  return (
    <g>
      <SteadyRect
        data-role-key={role}
        y={middle - height / 2}
        {...{ x, width, height, fill, strokeWidth }}
        stroke={line}
      />
      <Figure
        {...{ middle, width, fontSize }}
        figure={String(FLOOR_ROLES.indexOf(role) + 1)}
        x={x + width / 2}
        anchor="middle"
        color={ink}
        fit={{
          slotId: `legend.${role}.ordinal`,
          fieldPath: ["copy", role],
        }}
      />
    </g>
  );
}
