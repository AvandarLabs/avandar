/** The frames on which each part of the story starts. No theme moves them. */
export const BACKFILL_CUES = {
  /** The accent sets out for the revised snapshot. */
  accent: 40,
  /** The accent is there. */
  accentStands: 61,
  /** The first late report is picked up. */
  firstPickUp: 62,
  /** The last late report lies in its column under every theme. */
  lastLanding: 108,
  /** The revised total is told. */
  revisedTotal: 109,
} as const;

/** How late reports arrive, in frames of an even tempo. */
export type ArrivalPace = {
  /** From the pick-up of the first report to its landing. */
  travel: number;
  /** The longest a slow theme makes that. */
  longestTravel: number;
  /** From one landing to the next. */
  step: number;
  /** What keeps two landings apart when a theme has no stagger. */
  leastStep: number;
  /** How long a report takes that cannot come from the tray. */
  lastStep: number;
};

/** The most reports that are followed one by one, from the tray to a day. */
export const MOST_FLIGHTS = 3;

/** The pace of reports that are few enough to follow each one. */
export const FLIGHTS: ArrivalPace = {
  travel: 16,
  longestTravel: 20,
  step: 13,
  leastStep: 6,
  lastStep: 8,
};

/** The pace of more of them: one at a time, only over the last step. */
export const SHORT_STEPS: ArrivalPace = {
  travel: 4,
  longestTravel: 5,
  step: 4,
  leastStep: 2,
  lastStep: 4,
};
