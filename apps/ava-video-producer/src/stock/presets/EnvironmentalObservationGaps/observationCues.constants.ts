/** The frames on which each step of the observation happens. */
export const OBSERVATION_CUES = {
  /** The map opens under its cloud. */
  open: 16,
  /** The map has its full strength under every theme. */
  opened: 35,
  /** The cloud lifts and uncovers the readings and the hatched cells. */
  lift: 36,
  /** The cloud is gone under every theme. */
  lifted: 55,
  /** The two areas are counted. */
  areas: 56,
  /** The sampler comes to the map. */
  team: 70,
  /** The tool is on the place of the first visit. */
  contact: 82,
  /** From one contact to the next. */
  visitStep: 18,
} as const;
