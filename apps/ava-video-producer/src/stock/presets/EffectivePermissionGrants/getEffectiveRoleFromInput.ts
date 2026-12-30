import { getExclusionReasons } from "./getExclusionReasons";
import { PermissionRoles, type PermissionRole } from "./PermissionRoles";
import type { Input } from "./EffectivePermissionGrants.schema";

/** The highest role among the grants that count, or none. */
export function getEffectiveRoleFromInput({
  grants,
  restricted,
}: Readonly<Input>): PermissionRole {
  return grants.reduce<PermissionRole>((role, grant) => {
    const isCounting = getExclusionReasons({ grant, restricted }).length === 0;
    return isCounting &&
      PermissionRoles.rank[grant.role] > PermissionRoles.rank[role]
      ? grant.role
      : role;
  }, "none");
}
