/** The frames on which the parts of the graphic change. */
export const NETWORK_CUES = {
  /** The roads, their costs, the stops and the budget appear. */
  network: 12,
  /** All of them stand. */
  networkWhole: 39,
  /** The clock sets out. */
  clock: 40,
  /** The clock reaches the budget. */
  clockWhole: 119,
  /** What the budget did not reach is marked. */
  result: 120,
} as const;
