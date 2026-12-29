import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPieceSpan, VOLUME_CUES } from "./getPieceSpan";

type VolumeProgress = {
  /** How much of its length every item has, from 0 to 1. */
  measured: number;
  /** How much of its piece of the total an item has laid, from 0 to 1. */
  getLaid: (index: number) => number;
};

/** Frames a piece takes to be laid, before the theme's tempo. */
const PIECE_FRAMES = 8;

/** How far the items are measured and laid end to end on a frame. */
export function useVolumeProgress({
  frame,
  numItems,
}: Readonly<{ frame: number; numItems: number }>): VolumeProgress {
  const { scale, travel } = GraphicThemeHooks.useGraphicMotion();
  const { easing } = travel;
  const { sizes, measured } = VOLUME_CUES;
  return {
    measured: getCueProgress({
      frame,
      cue: sizes,
      frames: measured - sizes,
      last: measured,
      easing,
    }),
    getLaid: (index) => {
      const { from, to } = getPieceSpan({ index, numItems });
      return getSteadyProgress({
        frame,
        from: Math.max(from, to - scale(PIECE_FRAMES)),
        to,
        easing,
      });
    },
  };
}
