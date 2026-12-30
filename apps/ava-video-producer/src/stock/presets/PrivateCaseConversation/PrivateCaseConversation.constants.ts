/** Both rooms with everything that has a fixed place in them. */
export const CONVERSATION_LAYOUT = {
  /** The two rooms stand on one floor and are equally tall. */
  rooms: {
    meeting: { x: 48, y: 72, width: 550, height: 458 },
    waiting: { x: 650, y: 72, width: 262, height: 458 },
  },
  /** The wall between the rooms, and the opening in it. */
  doorway: { x: 623, top: 310, bottom: 450 },
  /** The people at the table sit behind it. */
  table: { x: 170, y: 322, width: 340, height: 48 },
  /** The upper left of both of the supporter's chairs. */
  chairs: { meeting: { x: 310, y: 385 }, waiting: { x: 760, y: 385 } },
  /** Where each person sits at first, by their role. */
  seats: {
    participant: { x: 220, y: 290 },
    worker: { x: 460, y: 290 },
    supporter: { x: 330, y: 410 },
  },
  /** Where the supporter's second chair is taken. */
  waitingX: 780,
  /** How far getting up lifts the supporter. */
  standingRise: 12,
} as const;
