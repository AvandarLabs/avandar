import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { PermissionCheckedSlot } from "./PermissionCheckedSlot";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./EffectivePermissionGrants.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  slots: readonly TextSlot[];
};
/** Resource, restriction and action labels stay independent of candidates. */
export function PermissionSceneHeadings({
  input,
  slots,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {" "}
      <CheckedLabels
        slots={slots}
        ids={["labels.resource", "requiredRole.label"]}
      />
      {input.restricted ? (
        <PermissionCheckedSlot slotId="restricted.notice" />
      ) : undefined}
    </g>
  );
}
