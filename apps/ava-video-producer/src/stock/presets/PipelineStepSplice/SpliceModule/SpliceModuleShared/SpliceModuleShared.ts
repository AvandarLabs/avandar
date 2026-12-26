/** A step's corner before the corner style scales it. */
const STEP_CORNER = 5;
/** Geometry shared by each pipeline card and its label. */
export const SpliceModuleShared = {
  /** A step's corner before the corner style scales it. */
  STEP_CORNER,
  /** A step card's box, relative to the card's origin, in canvas pixels. */
  STEP_BOX: { left: 0, top: 0, width: 140, height: 110 },
} as const;
