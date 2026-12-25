import {
  MARKER_HALF,
  ROD_FOOT_RANGE,
  ROD_FOOT_Y,
  ROD_TIP_RADIUS,
} from "./coordinationPlan.constants";
import type { RodGrip, StagePoint } from "./coordinationPlan.types";

type Options = Readonly<{ marker: StagePoint; grip: RodGrip }>;

/** A planning rod that holds a marker, from the hand to the marker's edge. */
export type HeldRod = Readonly<{
  /** Where the handler's hand holds the rod. */
  hand: StagePoint;

  /** The upper end of the rod. */
  tip: StagePoint;

  /** Where the grip at that end touches the marker. */
  contact: StagePoint;
}>;

/** The room between a marker's edge and the grip, for half its outline. */
const OUTLINE_ROOM = 1;

/** Finds where the rod and the hand are while they hold a marker. */
export function getRodFromMarker({ marker, grip }: Options): HeldRod {
  const reach = OUTLINE_ROOM + ROD_TIP_RADIUS;
  const tip = { x: marker.x + grip.x, y: marker.y + grip.y };
  const foot = tip.x + grip.lean * (ROD_FOOT_Y - tip.y);
  return {
    hand: {
      x: Math.min(ROD_FOOT_RANGE.right, Math.max(ROD_FOOT_RANGE.left, foot)),
      y: ROD_FOOT_Y,
    },
    tip,
    contact:
      grip.x === 0
        ? { x: marker.x, y: marker.y + MARKER_HALF.height + reach }
        : {
            x: marker.x + Math.sign(grip.x) * (MARKER_HALF.width + reach),
            y: marker.y,
          },
  };
}
