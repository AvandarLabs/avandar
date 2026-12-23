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

/** What one entry shows at least on the frame it starts being written. */
const FAINTEST = 0.2;

/**
 * Ink lands inside the fixed write window, and the mark's fill is a themed
 * press clamped inside the slot: tempo stretches the press, never the
 * confirmation cue it lands on. A press of zero still takes the last frame
 * of its window, so the fill lands on the cue instead of after it.
 */
export function useLedgerEntryProgress({
  index,
  frame,
}: Readonly<{ index: number; frame: number }>): LedgerEntryProgress {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { writeAt, confirmAt } = getEntrySchedule(index);
  const written = getSteadyProgress({
    frame,
    from: writeAt,
    to: writeAt + WRITE_FRAMES,
    easing: motion.reveal.easing,
  });
  const themedPress = motion.press.duration;
  const press = Number.isFinite(themedPress) ? themedPress : CONFIRM_OFFSET;
  const pressFrames = Math.min(CONFIRM_OFFSET, Math.max(1, press));
  return {
    writeAt,
    writing: frame < writeAt ? 0 : FAINTEST + (1 - FAINTEST) * written,
    fill: getSteadyProgress({
      frame,
      from: confirmAt - pressFrames,
      to: confirmAt,
      easing: motion.entrance.easing,
    }),
  };
}
