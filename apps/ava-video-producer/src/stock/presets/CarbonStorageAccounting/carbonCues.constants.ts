/** The frames on which each step of the transfer and the account happens. */
export const CARBON_CUES = {
  /** The operator's hand is on the wheel, and the valve opens. */
  contact: 54,
  /** The valve is open. Nothing has passed it yet. */
  opened: 57,
  /** The gas passes the valve. */
  flow: 61,
  /** Both pipes have arrived, one in the air and one in the vessel. */
  arrived: 80,
  /** The vessel holds what is stored. */
  filled: 91,
  /** The operations have drawn their lines and name their amounts. */
  rows: 98,
  /** Both operands of the net account stand side by side. */
  operands: 104,
  /** The bracket closes on the net result. */
  result: 110,
  /** Nothing moves from here on. */
  settled: 115,
} as const;
