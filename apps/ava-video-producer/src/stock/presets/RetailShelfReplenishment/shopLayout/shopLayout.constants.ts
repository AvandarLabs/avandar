/** The line everybody's feet and everything's wheels stand on. */
export const FEET = 416;

/** How high a unit is carried past a person, over the rim of the basket. */
export const CARRY = FEET - 57;

/** From an open end of the shelf to the middle of a unit that is outside. */
export const GATE = 19;

/** From the middle of a unit to the hand at its right edge. */
export const GRIP = 12;

/** The name of a good over its row. */
export const NAME = {
  /** How wide its column is. */
  width: 108,
  /** The size it is set in. */
  fontSize: 12,
  /** The most lines it may take. */
  maxLines: 5,
  /** How far its capitals reach over the line. */
  height: 9,
} as const;
