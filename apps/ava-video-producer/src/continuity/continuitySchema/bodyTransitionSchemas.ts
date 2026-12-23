import { z } from "zod";

const frame = z.number().int().nonnegative();
const part = z.number().gt(0).lt(1);
/**
 * An opaque band that crosses the stage with a wipe, `width` stage pixels wide.
 * The seam between the two diagrams runs down its middle, so the band covers
 * the outgoing diagram, then uncovers the incoming one, and no frame shows
 * both cut against each other.
 */
export const wipeBandSchema = z.strictObject({
  width: z.number().min(40).max(800),
});
/**
 * The subject an aperture opens on. It stops part of the way open, long enough
 * to recognize the detail inside while the outgoing diagram is still visible
 * around it, then opens the rest of the way.
 */
export const apertureFocusSchema = z.strictObject({
  /** The radius it holds, in stage pixels. */
  radius: z.number().positive().max(840),
  /**
   * The part of the overlap after which it has reached that radius. A part
   * rather than a frame, so the pause survives a longer or slowed overlap.
   */
  from: part,
  /** The part of the overlap after which it opens the rest of the way. */
  until: part,
  /**
   * An accent ring drawn around the origin in the last `before` frames ahead of
   * the overlap, which then becomes the rim of the opening. Leave it out for an
   * aperture without a rim.
   */
  ring: z
    .strictObject({
      radius: z.number().positive().max(840),
      before: frame.min(1),
    })
    .optional(),
});
