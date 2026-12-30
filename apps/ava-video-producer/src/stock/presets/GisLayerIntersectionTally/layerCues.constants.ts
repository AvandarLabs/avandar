/** The frames on which the layers move or something new is known. */
export const LAYER_CUES = {
  /** Both outlines set out for their place. */
  sheetsMove: 36,
  /** Both outlines lie in their place. */
  sheetsRegistered: 60,
  /** The hatch of the chosen area begins to show. */
  hatch: 68,
  /** The hatch is whole. */
  hatchWhole: 79,
  /** The chosen homes are ringed, and their rows say what each one adds. */
  chosen: 80,
  /** Both totals. Outlines that are switched off begin to leave. */
  totals: 100,
  /** Outlines that are switched off are gone. */
  outlinesGone: 112,
} as const;
