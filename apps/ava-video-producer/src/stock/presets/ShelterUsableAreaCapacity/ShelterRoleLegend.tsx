import { getCapacityFromFloorTiles } from "./getCapacityFromFloorTiles";
import { ShelterCapacityCheckedLabel } from "./ShelterCapacityCheckedLabel";
import type { Input } from "./ShelterUsableAreaCapacity.schema";
import type { ReactNode } from "react";

type Props = { input: Input };
const ROLES = ["sleeping", "circulation", "storage", "closed"] as const;

/** Every role is keyed to its floor geometry and exact area contribution. */
export function ShelterRoleLegend({ input }: Readonly<Props>): ReactNode {
  const { roleAreas } = getCapacityFromFloorTiles(input);
  return (
    <g>
      {ROLES.map((role, index) => {
        return (
          <g key={role}>
            <ShelterCapacityCheckedLabel
              slotId={`roleLegend.${role}.index`}
              text={String(index + 1)}
            />
            <ShelterCapacityCheckedLabel
              slotId={`copy.${role}`}
              text={input.copy[role]}
            />
            <ShelterCapacityCheckedLabel
              slotId={`roleLegend.${role}.area`}
              text={String(roleAreas[role])}
            />
          </g>
        );
      })}
    </g>
  );
}
