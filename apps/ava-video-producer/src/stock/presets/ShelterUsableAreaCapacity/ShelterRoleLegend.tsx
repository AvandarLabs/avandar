import { ShelterCapacityCheckedLabel } from "./ShelterCapacityCheckedLabel";
import type { Input } from "./ShelterUsableAreaCapacity.schema";
import type { ReactNode } from "react";

type Props = { input: Input };
/** Every role is keyed to its floor geometry and exact area contribution. */
export function ShelterRoleLegend({
  input: _input,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {(["sleeping", "circulation", "storage", "closed"] as const).map(
        (role) => {
          return (
            <g key={role}>
              <ShelterCapacityCheckedLabel
                slotId={`roleLegend.${role}.index`}
              />
              <ShelterCapacityCheckedLabel slotId={`copy.${role}`} />
              <ShelterCapacityCheckedLabel slotId={`roleLegend.${role}.area`} />
            </g>
          );
        },
      )}
    </g>
  );
}
