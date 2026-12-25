import { getRequestLayout } from "../coordinationRails";
import { CUE } from "./coordinationCues.constants";
import { getMixedPoint } from "./getMixedPoint";
import type { PersonPose } from "./coordinationPose.types";

type Options = Readonly<{
  /** Which request the representative points at. */
  targetIndex: number;

  /** Eased progress from 0 to 1 between two frames. */
  getProgress: (from: number, to: number) => number;
}>;

/** Where the representative stands, at the corner next to the requests. */
const SHOULDER = { x: 334, y: 485 } as const;
const HAND = { x: 324, y: 476 } as const;

/** The end of the pointer when it is at rest. */
const RESTING_TIP = { x: 325, y: 452 } as const;

/** The room between the card's edge and the middle of the pointer's end. */
const TOUCH_ROOM = 2.5;

/** The lowest spot the pointer can tap in front of the representative. */
const LOWEST_TAP = 471;

/** Finds the pose of the representative, who taps one request card. */
export function getRepresentativePose({
  targetIndex,
  getProgress,
}: Options): PersonPose {
  const { card } = getRequestLayout(targetIndex);
  const tap = {
    x: card.x + card.width + TOUCH_ROOM,
    y: Math.min(LOWEST_TAP, card.y + card.height / 2),
  };
  const share =
    getProgress(CUE.reach, CUE.tap) - getProgress(CUE.letGo, CUE.pointerRests);
  const tip = getMixedPoint({ from: RESTING_TIP, to: tap, share });
  return { shoulder: SHOULDER, hand: HAND, bend: tip, contact: tip };
}
