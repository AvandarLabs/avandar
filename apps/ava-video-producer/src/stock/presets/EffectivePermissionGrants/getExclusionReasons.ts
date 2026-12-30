import type { Input } from "./EffectivePermissionGrants.schema";

/** Why a grant does not count. */
export type ExclusionReason = "restricted" | "ineligible";

/**
 * Every reason for which a grant does not count, none if it does. Restriction
 * and eligibility are independent, so both may apply to one grant.
 */
export function getExclusionReasons({
  grant: { kind, eligible },
  restricted,
}: Readonly<{
  grant: Input["grants"][number];
  restricted: boolean;
}>): ExclusionReason[] {
  return [
    ...(restricted && kind === "app-default" ? ["restricted" as const] : []),
    ...(eligible ? [] : ["ineligible" as const]),
  ];
}
