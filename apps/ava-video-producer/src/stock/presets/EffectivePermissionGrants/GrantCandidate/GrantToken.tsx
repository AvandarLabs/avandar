import { PermissionCheckedSlot } from "../PermissionCheckedSlot";
import type { Input } from "../EffectivePermissionGrants.schema";
import type { ReactNode } from "react";

type Props = {
  grant: Input["grants"][number];
  index: number;
  x: number;
  y: number;
  closure: number;
  color: string;
};
/** The grant's token at its rank, pushed aside as its gate closes. */
export function GrantToken({
  grant,
  index,
  x,
  y,
  closure,
  color,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <circle
        data-grant-token={grant.id}
        cx={x + closure * 23}
        cy={y}
        r={11}
        fill={color}
      />
      <PermissionCheckedSlot slotId={`grants.${index}.label`} />
    </>
  );
}
