/** Sizes of the drawing in canvas units, shared by its parts. */

/** The battery's casing. */
export const VESSEL = {
  /** From the outer left edge to the outer right edge. */
  width: 164,
  /** Without the terminal on top. */
  height: 170,
} as const;
/** The contact on top of the casing. */
export const TERMINAL = {
  /** Along the top of the casing. */
  width: 48,
  /** How far it stands out of the casing. */
  height: 8,
} as const;
/** Room between the casing and the energy inside it. */
export const VESSEL_INSET = 10;
/** Size of every label on the canvas. */
export const LABEL_SIZE = 12;
