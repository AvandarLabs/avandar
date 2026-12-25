import { ROD_FOOT_RANGE } from "../coordinationPlan/coordinationPlan.constants";
import {
  getRodFromMarker,
  type HeldRod,
} from "../coordinationPlan/getRodFromMarker";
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
 * Finds how far a rod is out. It grows out of the fist along the line it is
 * held on, first up to the bend and then along the arm, so it never sweeps
 * over anything that the whole rod keeps clear of.
 */
function _getExtendedRod({
  held: { hand, bend, contact },
  share,
}: Readonly<{
  held: HeldRod;

  /** From 0 for a rod at rest to 1 for one that touches the marker. */
  share: number;
}>): HeldRod {
  const upright = Math.hypot(bend.x - hand.x, bend.y - hand.y);
  const arm = Math.hypot(contact.x - bend.x, contact.y - bend.y);
  const length = RESTING_LENGTH + (upright + arm - RESTING_LENGTH) * share;
  const reached = getMixedPoint({
    from: hand,
    to: bend,
    share: Math.min(1, length / upright),
  });
  return {
    hand,
    bend: reached,
    contact:
      length <= upright
        ? reached
        : getMixedPoint({
            from: bend,
            to: contact,
            share: Math.min(1, (length - upright) / (arm || 1)),
          }),
  };
}

/**
 * Finds the pose of the handler, who stays at the near edge. The hand keeps
 * its place beside the marker for as long as the rod holds it, and waits next
 * to that place otherwise.
 */
export function getHandlerPose({
  plan: { carryPath, grip },
  marker,
  getProgress,
}: Options): PersonPose {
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
  const { hand, bend, contact } = _getExtendedRod({
    held: getRodFromMarker({ marker, grip }),
    share:
      getProgress(CUE.standBy, CUE.hold) -
      getProgress(CUE.contact, CUE.rodDown),
  });
  const [movedHand, movedBend, movedContact] = [hand, bend, contact].map(
    ({ x, y }) => {
      return { x: x + aside, y };
    },
  );
  return {
    shoulder: {
      x: movedHand.x + SHOULDER.right,
      y: movedHand.y + SHOULDER.down,
    },
    hand: movedHand,
    bend: movedBend,
    contact: movedContact,
  };
}
