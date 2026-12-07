import { Motion } from "../../../../../motion";
import type { VideoMotion } from "../../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";

/** Frames the seal takes to close, ending as the batch completes. */
const SEAL_FRAMES = 2;

type SealOptions = {
  width: number;
  completeAt: number;
  frame: number;
  motion: VideoMotion;
};

function _getSealDashOffset({
  width,
  completeAt,
  frame,
  motion,
}: Readonly<SealOptions>) {
  const seal = motion.scale(SEAL_FRAMES);
  return (
    (width + 40) *
    (1 -
      Motion.ramp({
        frame,
        at: completeAt - seal,
        dur: seal,
        easing: motion.reveal.easing,
      }))
  );
}

/** Seal timing used by EnvelopeSeal within BatchFrame at batch completion. */
export const BatchFrameShared = {
  /** Width shared by the envelope fill and its title bounds. */
  WIDTH: 360,
  /** Height shared by the envelope fill and its title bounds. */
  HEIGHT: 130,
  /** Dash offset of the closing lid, including both 20-unit end segments. */
  getSealDashOffset: _getSealDashOffset,
} as const;
