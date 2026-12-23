import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  CONFIRM_OFFSET,
  getEntrySchedule,
  WRITE_FRAMES,
} from "./offlineLedgerSchedule";

/** One entry's writing and mark-fill progress on this frame. */
export type LedgerEntryProgress = Readonly<{
  writeAt: number;
  writing: number;
  fill: number;
}>;

/**
 * Ink lands inside the fixed write window, and the mark's fill is a themed
 * press clamped inside the slot: tempo stretches the press, never the
 * confirmation cue it lands on.
 */
export function useLedgerEntryProgress({
  index,
  frame,
}: Readonly<{ index: number; frame: number }>): LedgerEntryProgress {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { writeAt, confirmAt } = getEntrySchedule(index);
  return {
    writeAt,
    writing: getSteadyProgress({
      frame,
      from: writeAt,
      to: writeAt + WRITE_FRAMES,
      easing: motion.reveal.easing,
    }),
    fill: getSteadyProgress({
      frame,
      from: confirmAt - Math.min(CONFIRM_OFFSET, motion.press.duration),
      to: confirmAt,
      easing: motion.entrance.easing,
    }),
  };
}
