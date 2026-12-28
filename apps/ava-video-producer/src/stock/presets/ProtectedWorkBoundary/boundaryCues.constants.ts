/** The frames on which the schedule answers its request. */
export const BOUNDARY_CUES = {
  /** The plan appears with all its blocks. */
  plan: 12,
  /** The plan stands by. */
  planned: 37,
  /** The request appears at the worker's hand and sets out. */
  request: 38,
  /** It is over the asked block at the latest, and the block answers. */
  asked: 62,
  /** The answer shows in full. */
  answered: 68,
  /** The request turns away, and the answer goes. */
  turn: 74,
  /** The answer is gone. */
  calm: 88,
  /** A moved request is over its agreed block, and the hand lets go. */
  over: 96,
  /** The request rests, beside the worker or in its block. */
  rested: 118,
  /** The result is named. */
  result: 119,
  /** The hand is back. */
  released: 126,
} as const;
