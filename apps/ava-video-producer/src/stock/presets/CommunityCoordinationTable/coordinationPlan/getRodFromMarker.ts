import { ROD_FOOT_RANGE, ROD_FOOT_Y } from "./coordinationPlan.constants";
import type { RodGrip, StagePoint } from "./coordinationPlan.types";

type Options = Readonly<{ marker: StagePoint; grip: RodGrip }>;

/** A planning rod that holds a marker, from the hand to the marker's edge. */
export type HeldRod = Readonly<{
  /** Where the handler's hand holds the rod. */
  hand: StagePoint;

  /** Where the rod bends toward the marker. */
  bend: StagePoint;

  /** Where the end of the rod touches the marker. */
  contact: StagePoint;
}>;

/** Finds where the rod and the hand are while they hold a marker. */
export function getRodFromMarker({ marker, grip }: Options): HeldRod {
  const bend = { x: marker.x + grip.bend.x, y: marker.y + grip.bend.y };
  const foot = bend.x + grip.lean * (ROD_FOOT_Y - bend.y);
  return {
    hand: {
      x: Math.min(ROD_FOOT_RANGE.right, Math.max(ROD_FOOT_RANGE.left, foot)),
      y: ROD_FOOT_Y,
    },
    bend,
    contact: {
      x: marker.x + grip.contact.x,
      y: marker.y + grip.contact.y,
    },
  };
}
