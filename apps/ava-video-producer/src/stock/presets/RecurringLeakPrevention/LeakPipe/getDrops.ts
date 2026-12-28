import { TRAY } from "../leakLayout.constants";
import { DROPS_RESUME, DROPS_STOP } from "../leakScheduleHelpers";
import type { Input } from "../RecurringLeakPrevention.schema";

/** The radius of a drop. */
export const DROP_RADIUS = 4;

/** Frames from one drop to the next, and how far a drop falls in one. */
const INTERVAL = 10;
const SPEED = 5;
/** Just under the joint. */
const TOP = 293;
/** The floor, where a drop ends that no tray catches. */
const FLOOR = TRAY.top + TRAY.height;

/**
 * The heights of the drops on a frame, each keyed by the frame it left the
 * joint on. They all fall alike and end at the edge of the tray from the
 * moment it is under them. A shut pipe sends no new ones, and a pipe that
 * runs again only does so if it still leaks.
 */
export function getDrops({
  frame,
  retest,
  isCaught,
}: Readonly<{
  frame: number;
  retest: Input["retest"];
  isCaught: boolean;
}>): Array<{ left: number; y: number }> {
  const end = (isCaught ? TRAY.top - 1 : FLOOR) - DROP_RADIUS;
  const longest = Math.ceil((FLOOR - TOP) / SPEED / INTERVAL);
  const latest = Math.floor(frame / INTERVAL);
  return Array.from({ length: longest + 1 }, (_, index) => {
    const left = (latest - index) * INTERVAL;
    return { left, y: TOP + (frame - left) * SPEED };
  }).filter(({ left, y }) => {
    const isFromRetest = left >= DROPS_RESUME && retest === "still-leaking";
    return (left < DROPS_STOP || isFromRetest) && y <= end;
  });
}
