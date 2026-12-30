import { PERMISSION_LINES } from "./permissionLayout.constants";
import { PermissionRoles, type PermissionRole } from "./PermissionRoles";

/** The height of a role's line. */
export function getPermissionLineY(role: PermissionRole): number {
  const { lowest, pitch } = PERMISSION_LINES;
  return lowest - PermissionRoles.rank[role] * pitch;
}
