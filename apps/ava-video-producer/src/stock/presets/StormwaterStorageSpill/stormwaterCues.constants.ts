/** The frames on which each step of the storm event happens. */
export const STORMWATER_CUES = {
  /** The operator's hand starts to turn the wheel. */
  turn: 32,
  /** The wheel is set. The inflow sets out from its label. */
  inflow: 41,
  /** The inflow reaches the floor of the basin. */
  landed: 50,
  /** The water rises, and both outlets start to run. */
  rise: 51,
  /** The outlets reach their places, which fill from here on. */
  delivered: 64,
  /** All infiltrated and discharged water is there. Its amounts are known. */
  drained: 80,
  /** The water stands at its level. What the basin holds is known. */
  held: 84,
  /** What is left goes over the crest. */
  spill: 85,
  /** It lands at the outfall and gathers there. */
  outfall: 100,
  /** All of it is there. Its amount is known, also when it is 0. */
  spilled: 106,
  /** The equation starts to show. */
  equation: 108,
  /** The equation is whole, and all is still. */
  settled: 114,
} as const;
