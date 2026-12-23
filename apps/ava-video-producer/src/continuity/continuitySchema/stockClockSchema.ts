import { z } from "zod";

const frame = z.number().int().nonnegative();
/**
 * When a stock beat's diagram plays, for a beat that has to show one still
 * while something else happens, for example while a transition uncovers it.
 * The diagram holds `holdFrame` until beat frame `releaseAt`, then plays on
 * from there at the shared rate to the beat's `settleFrame`. Leave the clock
 * out for a diagram that starts with its beat, on stock frame 12.
 *
 * An incoming overlap that finishes after `releaseAt`, because it was made
 * longer or a theme slowed it, holds the diagram until it has finished. The
 * beat's camera then starts as many frames later as the diagram does.
 *
 * Behind an aperture with a pause, the camera's route up to `releaseAt`, or up
 * to the end of the authored overlap if that comes first, fits the overlap
 * that is played, however fast a theme or a motion speed makes the transition
 * and the camera. So a pull-back authored to end there ends with the overlap.
 */
export const stockClockSchema: z.ZodObject<
  { holdFrame: z.ZodNumber; releaseAt: z.ZodNumber },
  z.core.$strict
> = z.strictObject({
  /** The still, as a frame of the preset's own 180-frame clip. */
  holdFrame: frame.max(165),
  /** The beat frame that releases it. */
  releaseAt: frame,
});
