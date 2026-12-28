/** Where each person sits. Two face each other and one sits to the side. */
export const DIALOGUE_SEATS = {
  /** On the left, facing right. */
  participant: { x: 210, y: 482 },
  /** On the right, facing left. */
  worker: { x: 750, y: 482 },
  /** In front of the table, off the line between the other two. */
  interpreter: { x: 480, y: 502 },
} as const;
