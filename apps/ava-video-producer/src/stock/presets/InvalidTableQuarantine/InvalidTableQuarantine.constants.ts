/** Fixed places of the quarantine scene, in canvas units. */
export const QUARANTINE_LAYOUT = {
  /** The part of the table its rows fill and its shutter covers. */
  rows: { x: 110, y: 155, width: 520, height: 300 },
  /** One row of the table, and the distance from it to the next one. */
  row: { firstY: 158, step: 70, width: 520, height: 62, baseline: 37 },
  /** Where the attempted row stays: under the table, outside of its cover. */
  attempt: { x: 110, y: 500 },
  /** How far right of its place a replacement sheet starts from. */
  sheetTravel: 60,
} as const;
