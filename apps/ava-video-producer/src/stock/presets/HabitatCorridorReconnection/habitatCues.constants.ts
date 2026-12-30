/** The frames on which each step of the plan and the balance happens. */
export const HABITAT_CUES = {
  /** The planner reaches for the control. */
  reach: 18,
  /** The hand is on it. The stage, the name and the size of the strip show. */
  decided: 28,
  /** The strip lies on the ground from one patch to the other. */
  laid: 57,
  /** The deck starts to rise over the road. */
  rise: 58,
  /** It is up, and the road is free under it. */
  raised: 79,
  /** The second band shows, still with the land of the first one. */
  compare: 80,
  /** Something sets out along the strip, where the input asks for it. */
  travel: 84,
  /** All of the strip's land has moved. The new areas are known. */
  moved: 98,
  /** Nothing moves from here on. */
  settled: 111,
} as const;
