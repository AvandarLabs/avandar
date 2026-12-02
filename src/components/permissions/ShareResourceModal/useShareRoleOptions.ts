import { useLingui } from "@lingui/react/macro";
import type { RoleLevel } from "$/models/Permissions/Permissions.types";

/** Localized Viewer / Editor / Admin options for share role selects. */
export function useShareRoleOptions(): Array<{
  value: RoleLevel;
  label: string;
}> {
  const { t } = useLingui();
  return [
    { value: "viewer", label: t`Viewer` },
    { value: "editor", label: t`Editor` },
    { value: "admin", label: t`Admin` },
  ];
}
