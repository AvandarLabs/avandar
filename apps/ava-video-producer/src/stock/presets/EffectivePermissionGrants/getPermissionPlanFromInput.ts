import { getEffectiveRoleFromInput } from "./getEffectiveRoleFromInput";
import { getExclusionReasons } from "./getExclusionReasons";
import { PERMISSION_SLOTS } from "./permissionLayout.constants";
import { PermissionRoles, type PermissionRole } from "./PermissionRoles";
import type { Input } from "./EffectivePermissionGrants.schema";
import type { ExclusionReason } from "./getExclusionReasons";

/** One grant in its own column, and what becomes of it. */
export type PermissionGrant = {
  grant: Input["grants"][number];
  index: number;
  /** The middle of its column. */
  x: number;
  reasons: ExclusionReason[];
  /** Whether it goes away once its reason has been read. */
  isHidden: boolean;
  /** Whether it is one of the highest grants that count. */
  isBest: boolean;
};

/** The whole calculation, from each grant to the verdict. */
export type PermissionPlan = {
  grants: PermissionGrant[];
  effective: PermissionRole;
  required: Input["requiredRole"];
  verdict: "allowed" | "denied";
};

/** Reads what each grant contributes, and the verdict on the action. */
export function getPermissionPlanFromInput(
  input: Readonly<Input>,
): PermissionPlan {
  const { restricted, requiredRole: required, showExcludedGrants } = input;
  const { rank } = PermissionRoles;
  const effective = getEffectiveRoleFromInput(input);
  return {
    grants: input.grants.map((grant, index) => {
      const reasons = getExclusionReasons({ grant, restricted });
      const isExcluded = reasons.length > 0;
      return {
        grant,
        index,
        x: PERMISSION_SLOTS.left + index * PERMISSION_SLOTS.pitch,
        reasons,
        isHidden: isExcluded && !showExcludedGrants,
        isBest: !isExcluded && grant.role === effective,
      };
    }),
    effective,
    required,
    verdict: rank[effective] >= rank[required] ? "allowed" : "denied",
  };
}
