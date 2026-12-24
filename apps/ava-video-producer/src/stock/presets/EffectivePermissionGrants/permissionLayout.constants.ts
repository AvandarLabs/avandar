import { PermissionRoles, type PermissionRole } from "./PermissionRoles";

/** The line of the lowest role, and from one role to the next. */
const LOWEST = 440;
const PITCH = 90;

/** The lines of the roles across the stage. */
export const PERMISSION_LINES = {
  /** Where every line starts. */
  left: 210,
  /** Where every line ends. */
  right: 820,
  /** The line on which nothing is granted. */
  lowest: LOWEST,
  /** From one line to the next. */
  pitch: PITCH,
  /** The line of the highest role. */
  highest: LOWEST - PermissionRoles.rank.admin * PITCH,
} as const;

/** The columns in which grants rise. */
export const PERMISSION_SLOTS = {
  /** The middle of the first column. */
  left: 255,
  /** From one column to the next. */
  pitch: 90,
  /** The room for words in a column. */
  width: 80,
  /** The radius of a grant. */
  radius: 11,
  /** The radius of the circle around one of the best grants. */
  bestRadius: 16,
} as const;

/** The column in which the ring of the effective role moves. */
export const PERMISSION_RESULT = {
  /** The middle of the column. */
  x: 680,
  /** The place in which the ring waits, below all lines. */
  waiting: 490,
  /** The radius of the ring. */
  radius: 14,
  /** Where words stand beside the waiting place. */
  wordsLeft: 704,
} as const;

/** The mark of the required role, right of the ring. */
export const PERMISSION_REQUIRED = {
  /** The back of the mark. */
  left: 725,
  /** From its back to its tip. */
  width: 16,
  /** From its middle to its upper corner. */
  reach: 10,
  /** Where words stand beside the mark. */
  wordsLeft: 752,
  /** The room for words beside the mark. */
  wordsWidth: 180,
} as const;

/** The height of a role's line. */
export function getPermissionLineY(role: PermissionRole): number {
  return LOWEST - PermissionRoles.rank[role] * PITCH;
}
