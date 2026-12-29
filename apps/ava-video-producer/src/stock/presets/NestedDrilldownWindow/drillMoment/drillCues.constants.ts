/** The frames of one narrowing. */
export type StepCues = {
  /** The first frame the chosen part has its window on. */
  mark: number;
  /** From here on the rest leaves, and then the others move together. */
  leave: number;
  /** Nothing moves any more, and the choice stands in the path. */
  commit: number;
};

/** The frames on which the records appear and are narrowed down twice. */
export const DRILL_CUES = {
  overview: 12,
  /** The overview can be read by here, whatever the theme's tempo is. */
  overviewReady: 36,
  group: { mark: 39, leave: 39, commit: 66 },
  subgroup: { mark: 79, leave: 91, commit: 124 },
} satisfies Record<string, number | StepCues>;
