/** The frames on which the parts of the comparison come in. */
export const CHARGE_CUES = {
  /** The first row is compared. */
  firstRow: 38,
  /** From one row to the next. */
  rowFrames: 8,
  /** How long an equal row takes to meet its billed value. */
  meetFrames: 7,
  /** Every row is compared, so the verdict is known. */
  verdict: 77,
  /** The amounts appear, and bars of equal cases start to grow. */
  amounts: 78,
  /** Both bars have their full length at the latest. */
  measured: 114,
  /** The difference, its bracket and what follows from it. */
  difference: 115,
};

/** The frame on which a row is compared. */
export function getRowCue(index: number): number {
  return CHARGE_CUES.firstRow + index * CHARGE_CUES.rowFrames;
}
