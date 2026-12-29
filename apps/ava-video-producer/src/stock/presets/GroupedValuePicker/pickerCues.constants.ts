/** The frames on which each part of the graphic answers. */
export const PICKER_CUES = {
  /** The records, the field name and the rule. */
  opening: 12,
  /** The empty groups, their order and the empty result field. */
  board: 20,
  /** Everything from the opening stands. */
  openingEnd: 33,
  /** A record that does not count says so. */
  leftOut: 34,
  /** That status stands. */
  leftOutEnd: 46,
  /** Copies lie on their records, still at rest. */
  copies: 56,
  /** The groups that share the highest count, if there is more than one. */
  tie: 85,
  /** Those groups are marked. */
  tieEnd: 93,
  /** The group that wins, and how often its value was recorded. */
  winner: 96,
  /** The winning group is named. */
  winnerEnd: 103,
  /** The line from the winning group to the field. */
  trace: 101,
  /** The line touches the field. */
  traceEnd: 111,
  /** The value and its unit in the field. */
  value: 111,
  /** The field is complete. */
  valueEnd: 119,
} as const;
