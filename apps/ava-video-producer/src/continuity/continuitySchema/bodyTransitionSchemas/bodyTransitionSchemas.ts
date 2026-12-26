import { z } from "zod";

const frame = z.number().int().nonnegative();
const part = z.number().gt(0).lt(1);
/**
 * When words change in an overlap, as parts of it, so that no frame shows two
 * sets of words on top of each other. Shapes go on with the transition.
 *
 * In a diagram only its labels count as words. A product or a statement counts
 * as words as a whole. A title in its own lane keeps the clock of `titleFrom`.
 */
export const inkSchema = z
  .strictObject({
    /** All words of the leaving beat are gone after this part. */
    outBy: z.number().gt(0).max(1),
    /** The first words of the coming beat start to appear after this part. */
    inFrom: z.number().min(0).lt(1),
  })
  .refine(({ outBy, inFrom }) => {
    return inFrom >= outBy;
  }, "New words cannot appear before the old ones are gone");
/**
 * The part of a spatial move's time that is blurred, taken from around its
 * fastest stretch.
 */
export const blurWindowSchema = z.number().gt(0).max(1);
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
 * Half the height of a diagram, in its own units. An opening of this radius
 * still leaves both ends of the outgoing diagram around it.
 */
const pauseRadius = z.number().positive().max(300);
/**
 * The subject an aperture opens on. It stops part of the way open, long enough
 * to recognize the detail inside while the outgoing diagram is still visible
 * around it, then opens the rest of the way.
 *
 * Its point and radii use the units of the outgoing diagram, a stage of 960 by
 * 600, so the opening stays on its subject, and frames as much of it, wherever
 * a theme puts the diagram and however its camera frames it.
 */
export const apertureFocusSchema = z.strictObject({
  /** The subject's middle. It takes the place of a transition's `origin`. */
  on: z.strictObject({
    x: z.number().min(0).max(960),
    y: z.number().min(0).max(600),
  }),
  /**
   * The radius it holds. A camera that shows the subject larger opens it wider
   * on the stage, up to half the height of the diagram's area.
   */
  radius: pauseRadius,
  /**
   * The part of the overlap after which it has reached that radius. A part
   * rather than a frame, so the pause survives a longer or slowed overlap.
   */
  from: part,
  /** The part of the overlap after which it opens the rest of the way. */
  until: part,
  /**
   * An accent ring drawn around the subject in the last `before` frames ahead
   * of the overlap, which then becomes the rim of the opening. Leave it out for
   * an aperture without a rim.
   */
  ring: z
    .strictObject({
      radius: pauseRadius,
      before: frame.min(1),
    })
    .optional(),
});
