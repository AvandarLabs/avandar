/** The frames on which each step of the transaction starts and stands. */
export const OUTBOX_CUES = {
  /** The drafts appear and are written. */
  write: 29,
  /** Both drafts are complete, whatever tempo the theme has. */
  writeEnd: 82,
  /** The clamp sets out to close on the frame. */
  clamp: 73,
  /** The clamp rests, and nothing changes until the outcome. */
  clampEnd: 95,
  /** Record, ticket, stamp and words change together, and the drafts empty. */
  outcome: 111,
  /** The empty drafts are gone. */
  clearEnd: 139,
} as const;
