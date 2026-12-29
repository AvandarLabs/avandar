import {
  PERMISSION_RESULT,
  PERMISSION_SLOTS,
} from "./permissionLayout.constants";
import type { PermissionPlan } from "./getPermissionPlanFromInput";

/** One stretch of the line from the best grants to the ring's column. */
export type TraceStretch = { left: number; right: number };

/** The room around each kind of grant on the line. */
const CLEAR = PERMISSION_SLOTS.bestRadius + 6;
const CLEAR_OF_GATE = 26;
/** Less than this is no line. */
const SHORTEST = 4;

/**
 * The line from the first of the best grants to the ring's column. It passes
 * every grant of the same role in between with a gap, and hidden ones without.
 */
export function getPermissionTrace({
  grants,
  effective,
}: Readonly<PermissionPlan>): TraceStretch[] {
  const first = grants.find(({ isBest }) => {
    return isBest;
  });
  if (!first) {
    return [];
  }
  const standing = grants.filter(({ grant, index, isHidden }) => {
    return grant.role === effective && index >= first.index && !isHidden;
  });
  const end =
    PERMISSION_RESULT.x -
    PERMISSION_RESULT.radius -
    (CLEAR - CLEAR_OF_GATE / 2);
  return standing.flatMap(({ x, isBest }, place) => {
    const left = x + (isBest ? CLEAR : CLEAR_OF_GATE);
    const following = standing[place + 1];
    const right = following ? following.x - CLEAR : end;
    return right - left > SHORTEST ? [{ left, right }] : [];
  });
}
