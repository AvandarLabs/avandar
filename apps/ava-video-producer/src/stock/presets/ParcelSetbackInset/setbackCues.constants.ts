/** When each part of the story starts, in frames of the clip. */
export const SETBACK_CUES = {
  /** The plots and their own sizes. */
  plots: 12,
  /** The plots stand. */
  plotsDrawn: 36,
  /** The inner lines set out from the outlines. */
  insetStarts: 39,
  /** They have come the whole distance. */
  insetEnds: 75,
  /** What is left of the first plot. The others follow one by one. */
  rest: 76,
  /** From one plot's answer to the next. */
  restStep: 9,
  /** The outline of the building, its name and its size. */
  building: 103,
  /** The building starts to fill. */
  buildingFills: 112,
  /** It is solid. */
  buildingStands: 121,
} as const;
