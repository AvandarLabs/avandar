import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** The frames in which one child fills and is then read. */
export type TransferWindow = {
  /** The last frame with the child's level at rest before it fills. */
  start: number;
  /** The frame its level has settled on. */
  settled: number;
  /** The last frame of its reading hold. */
  end: number;
};

/** Every cue of `SpecimenAliquotBalance`, in the order they happen. */
export type AliquotSchedule = {
  transfers: TransferWindow[];
  /** The first frame of the final balance. */
  balanceAt: number;
};

type Motion = Pick<VideoMotion, "scale" | "travel">;

const FIRST_TRANSFER = 34;
const LAST_TRANSFER_END = 101;
/** With two children the balance follows sooner and holds for longer. */
const PAIR_WINDOWS = [
  { start: FIRST_TRANSFER, end: 58 },
  { start: 59, end: 84 },
];
const TRANSFER_FRAMES = 18;
/** The settled frames at the end of a window, at any tempo. */
const LEAST_READING_FRAMES = 4;

function _getWindows(
  numChildren: number,
): Array<Pick<TransferWindow, "start" | "end">> {
  if (numChildren <= PAIR_WINDOWS.length) {
    return PAIR_WINDOWS.slice(0, numChildren);
  }
  const length = (LAST_TRANSFER_END + 1 - FIRST_TRANSFER) / numChildren;
  return Array.from({ length: numChildren }, (_, index) => {
    const start = FIRST_TRANSFER + index * length;
    return { start, end: start + length - 1 };
  });
}

/**
 * One window per child, none of which overlap, and the balance after the last
 * one. The theme's tempo changes how long a child fills within its window,
 * never which window it has, so the order holds under every theme. Read by
 * `getAliquotAnimation` for the levels and by `getAliquotFocus` for the pair
 * that is outlined.
 */
export function getAliquotSchedule({
  numChildren,
  motion,
}: Readonly<{ numChildren: number; motion: Motion }>): AliquotSchedule {
  const transfers = _getWindows(numChildren).map(({ start, end }) => {
    const longest = end - start - LEAST_READING_FRAMES;
    const settled = start + Math.min(motion.scale(TRANSFER_FRAMES), longest);
    return { start, settled, end };
  });
  return {
    transfers,
    balanceAt: transfers[transfers.length - 1].end + 1,
  };
}

/** How much of one child's volume has arrived, from 0 to 1. */
export function getTransferProgress({
  transfer,
  frame,
  motion,
}: Readonly<{
  transfer: TransferWindow;
  frame: number;
  motion: Motion;
}>): number {
  return getSteadyProgress({
    frame,
    from: transfer.start,
    to: transfer.settled,
    easing: motion.travel.easing,
  });
}
