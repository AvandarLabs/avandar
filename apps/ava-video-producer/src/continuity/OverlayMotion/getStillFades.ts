/** Frames a fade takes when a diagram does not set its own. */
const STANDARD_FADE = 20;

/**
 * Frames on which a still diagram is only partly there, at its start and at its
 * end. The schema checks the hold between them, and the card and its mark fade
 * with them.
 */
export function getStillFades({
  entryFrames = STANDARD_FADE,
  exitFrames = STANDARD_FADE,
}: Readonly<{ entryFrames?: number; exitFrames?: number }>): {
  entry: number;
  exit: number;
} {
  return { entry: entryFrames, exit: exitFrames };
}
