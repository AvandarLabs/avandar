/** The theme's curves, as the poses of the scene use them. */
export type BallotEasings = {
  /** The travel curve, arriving on the last frame of a move. */
  landing: (progress: number) => number;
  /** For what fades in. */
  entrance: (progress: number) => number;
  /** For what fades out. */
  exit: (progress: number) => number;
};
