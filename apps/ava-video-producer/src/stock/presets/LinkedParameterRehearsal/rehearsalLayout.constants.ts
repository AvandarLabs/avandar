/** The ruler of every row. */
export const RULER = {
  /** Where its lowest value stands. */
  left: 380,
  /** Where its highest value stands. */
  right: 650,
  /** How far its end marks reach on either side. */
  tick: 7,
};
/** The height of every ruler on the stage. */
export const ROWS = {
  /** The source's ruler. */
  source: 170,
  /** The ruler of the first output. */
  firstOutput: 252,
  /** From one output's ruler to the next one. */
  step: 90,
};
/**
 * Where the first coupling turns down to its output. Each next one turns a
 * step higher and a step further left, so it goes around the ones before it.
 */
export const TURN = {
  /** How far left the first one goes. */
  x: 366,
  /** The height it goes left at. */
  y: 216,
  /** From one coupling to the next, both ways. */
  step: 6,
};
/** The column of headings and rules left of the rulers. */
export const HEADINGS = {
  /** Its left edge. */
  x: 64,
  /** The width a heading breaks at. */
  width: 270,
};
/** The room a coupling leaves beside the end of a rule. */
export const RULE_SIDE = 4;
/** The column of units and readouts right of the rulers. */
export const READOUTS = {
  /** Its left edge. */
  x: 716,
  /** The room a unit or a readout has. */
  width: 180,
};
