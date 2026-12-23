import { getReleasedContentFromBeat } from "../ContinuityBeatView/getReleasedContentFromBeat";
import { ContinuityTimeline } from "../ContinuityTimeline/ContinuityTimeline";
import type { ContinuityBeat } from "./continuitySchema";
/** Check that a held diagram still has its reveal, and the time to play it. */
export function validateBeatClock({
  beat,
  issue,
}: Readonly<{ beat: ContinuityBeat; issue: (message: string) => void }>): void {
  if (beat.content.kind !== "stock" || !beat.content.clock) {
    return;
  }
  const { settleFrame, clock } = beat.content;
  if (clock.holdFrame > settleFrame) {
    issue("A diagram cannot be held past its settled frame");
  }
  try {
    const released = getReleasedContentFromBeat(beat);
    if (
      released.kind === "stock" &&
      released.clock &&
      ContinuityTimeline.getStockSettleFrame({
        settleFrame,
        clock: released.clock,
      }) >= beat.duration
    ) {
      issue("A held diagram must settle within its beat");
    }
  } catch {
    issue("A held diagram requires valid overlap timing");
  }
}
