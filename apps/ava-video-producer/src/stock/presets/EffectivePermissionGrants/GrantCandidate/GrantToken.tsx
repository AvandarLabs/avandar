import { PERMISSION_SLOTS } from "../permissionLayout.constants";
import type { Input } from "../EffectivePermissionGrants.schema";
import type { ReactNode } from "react";

type Props = {
  grant: Input["grants"][number];
  x: number;
  y: number;
  accent: string;
};

/** The disc of a grant, at whatever height it has reached. */
export function GrantToken({
  grant,
  x,
  y,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <circle
      data-grant-token={grant.id}
      cx={x}
      cy={y}
      r={PERMISSION_SLOTS.radius}
      fill={accent}
    />
  );
}
