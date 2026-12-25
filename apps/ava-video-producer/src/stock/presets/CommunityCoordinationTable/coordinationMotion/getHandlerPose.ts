import { ROD_FOOT_RANGE } from "../coordinationPlan/coordinationPlan.constants";
import { getRodFromMarker } from "../coordinationPlan/getRodFromMarker";
import { CUE } from "./coordinationCues.constants";
import { getMixedPoint } from "./getMixedPoint";
import type {
  CoordinationPlan,
  StagePoint,
} from "../coordinationPlan/coordinationPlan.types";
import type { PersonPose } from "./coordinationPose.types";

type Options = Readonly<{
  plan: CoordinationPlan;

  /** Where the marker that moves is on this frame. */
  marker: StagePoint;

  /** Eased progress from 0 to 1 between two frames. */
  getProgress: (from: number, to: number) => number;
}>;

/** How far the shoulder is from the hand that holds the rod. */
const SHOULDER = { right: 14, down: 10 } as const;

/** How far from the marker's lane the handler waits before the move. */
const WAITING_ROOM = 72;

/** How far the handler steps aside after the move. */
const STEP_ASIDE = 28;

/** How long the rod is when nobody uses it. */
const RESTING_LENGTH = 23;

/** Steps to the right along the edge, or to the left without room there. */
function _getSideStep({
  lane,
  distance,
}: Readonly<Record<"lane" | "distance", number>>): number {
  return lane + distance <= ROD_FOOT_RANGE.right ? distance : -distance;
}

/**
 * Finds the pose of the handler, who stays at the near edge. The hand is under
 * the marker for as long as the rod holds it, and next to its lane otherwise.
 */
export function getHandlerPose({
  plan: { carryPath, grip },
  marker,
  getProgress,
}: Options): PersonPose {
  const held = getRodFromMarker({ marker, grip });
  const [start, end] = [carryPath[0], carryPath[carryPath.length - 1]].map(
    (slot) => {
      return getRodFromMarker({ marker: slot, grip }).hand.x;
    },
  );
  const aside =
    _getSideStep({ lane: start, distance: WAITING_ROOM }) *
      (1 - getProgress(CUE.walkIn, CUE.standBy)) +
    _getSideStep({ lane: end, distance: STEP_ASIDE }) *
      getProgress(CUE.rodDown, CUE.rest);
  const raised =
    getProgress(CUE.standBy, CUE.rodUp) - getProgress(CUE.release, CUE.rodDown);
  const closed =
    getProgress(CUE.rodUp, CUE.hold) - getProgress(CUE.contact, CUE.release);
  const length = Math.hypot(held.tip.x - held.hand.x, held.tip.y - held.hand.y);
  const resting = RESTING_LENGTH / length;
  const tip = getMixedPoint({
    from: held.hand,
    to: held.tip,
    share: resting + (1 - resting) * raised,
  });
  const contact = {
    x: tip.x + (held.contact.x - held.tip.x) * closed,
    y: tip.y + (held.contact.y - held.tip.y) * closed,
  };
  const [hand, movedTip, movedContact] = [held.hand, tip, contact].map(
    ({ x, y }) => {
      return { x: x + aside, y };
    },
  );
  return {
    shoulder: { x: hand.x + SHOULDER.right, y: hand.y + SHOULDER.down },
    hand,
    tip: movedTip,
    contact: movedContact,
  };
}
