import { ZONE } from "../stationLayout.constants";
import type { Input } from "../ExpectationOverlayCheck.schema";
import type { CaseState } from "../getCaseState";

/** Where the moving outline is, from the first baseline of its case. */
export type OutlinePose = {
  /** The edge that a hinge holds, or the upper edge of a sheet that lowers. */
  edge: number;
  /** How high it looks. A sheet that stands on its hinge is a mere line. */
  height: number;
  /** Whether it stands over its edge, before it has turned past it. */
  isFoldedBack: boolean;
};

/** How far a lowered sheet comes down. */
const FALL = 58;
/** How much of that is left when there is nothing to lie down on. */
const SHORT_FALL = 39;
/** How far a sheet lifts off a value that differs. */
const LIFT = 30;

/** Half a turn: from folded back to lying on the observed frame. */
const HALF_TURN = Math.PI;
/** Where a hinge stops with nothing to lie on, and where it opens again to. */
const OPEN = 0.72 * Math.PI;
/** The least height of the outline, when it is seen from its edge. */
const EDGE_ON = 1;

/** How far the sheet has turned from lying down, in radians. */
function _getOpening({
  state,
  registered,
  parted,
}: Readonly<{
  state: CaseState;
  registered: number;
  parted: number;
}>): number {
  if (state === "unobserved") {
    return HALF_TURN - registered * (HALF_TURN - OPEN);
  }
  const lifted = state === "mismatch" ? parted * OPEN : 0;
  return HALF_TURN * (1 - registered) + lifted;
}

/** Where the outline of what was expected is, for either way to move it. */
export function getOutlinePose({
  sheetMotion,
  ...progress
}: Readonly<{
  sheetMotion: Input["sheetMotion"];
  state: CaseState;
  /** From 0 at rest to 1 on the observed frame. */
  registered: number;
  /** From 0 on the observed frame to 1 clear of it. */
  parted: number;
}>): OutlinePose {
  const { height, target } = ZONE;
  if (sheetMotion === "hinge") {
    const shown = Math.cos(_getOpening(progress));
    return {
      edge: target,
      height: Math.max(EDGE_ON, Math.abs(shown) * height),
      isFoldedBack: shown < 0,
    };
  }
  const { state, registered, parted } = progress;
  const fall = state === "unobserved" ? FALL - SHORT_FALL : FALL;
  const lift = state === "mismatch" ? parted * LIFT : 0;
  const edge = target - FALL + registered * fall - lift;
  return { edge, height, isFoldedBack: false };
}
