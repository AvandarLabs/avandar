import { CameraTrack } from "../../motion-components/CameraTrack/CameraTrack";
import { getReleasedContentFromBeat } from "../ContinuityBeatView/getReleasedContentFromBeat";
import { ContinuityTimeline } from "../ContinuityTimeline/ContinuityTimeline";
import type { ContinuityBeat } from "./continuitySchema";
/** Whether a longer overlap pushes a held diagram's camera past its beat. */
function _isCameraPushedOut({
  released,
  beat,
}: Readonly<{
  released: ContinuityBeat["content"];
  beat: ContinuityBeat;
}>): boolean {
  if (released.kind !== "stock" || beat.content.kind !== "stock") {
    return false;
  }
  const { camera, cameraOptions: options } = released;
  // A camera that is not delayed is checked with every other beat's.
  return camera && camera !== beat.content.camera
    ? CameraTrack.retime({ keys: camera, options }).some(({ at }) => {
        return at >= beat.duration;
      })
    : false;
}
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
    if (_isCameraPushedOut({ released, beat })) {
      issue("A held diagram's camera must stay within its beat");
    }
  } catch {
    issue("A held diagram requires valid overlap timing");
  }
}
