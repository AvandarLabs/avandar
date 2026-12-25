/** Where a length of zero is, for everything that is measured. */
export const ZERO_X = 200;

/** One unit of length on the stage. */
const UNIT_WIDTH = 65;

/** The most units there is room for. */
export const MOST_UNITS = 8;

/** The line that the lengths are read off. */
export const RULER_Y = 404;

/** The top of the promised outline, whose foot is on the ruler's. */
export const PROMISE_TOP = 326;

/** The top of what was built, and where both of them stand. */
export const STRUCTURE_TOP = 333;

/** The foot of the outline and of the structure. */
export const STRUCTURE_FOOT = 396;

/** The height of the tape, which is that of the observers' shoulders. */
export const TAPE_Y = 456;

/** The height of the bracket between the two ends. */
export const BRACKET_Y = 300;

/** The top of the mark over each end. */
export const MARK_TOP = 308;

/** Where a length ends on the stage. */
export function getEndX(length: number): number {
  return ZERO_X + UNIT_WIDTH * length;
}
