/** The frames on which each step of the allocation and the budget happens. */
export const AQUIFER_CUES = {
  /** The planner reaches for the control. */
  reach: 28,
  /** The hand is on the knob and starts to set it. */
  hold: 36,
  /** The knob is set. Approved and refused are named beside it. */
  decided: 45,
  /** Both names stand there, before any water moves. */
  named: 51,
  /** The recharge sets out toward the tank. */
  inflow: 52,
  /** It touches the wall. Only from here on does the level rise. */
  contact: 60,
  /** All of the recharge is in the tank. */
  full: 75,
  /** Both outflows leave the tank, and the level falls. */
  outflow: 76,
  /** Their lines have arrived at the edge of the diagram. */
  delivered: 94,
  /** All of both outflows has left. The end value is known. */
  closed: 112,
  /** Nothing moves from here on. */
  settled: 124,
} as const;
