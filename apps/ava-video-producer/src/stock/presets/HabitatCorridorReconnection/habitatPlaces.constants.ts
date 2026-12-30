/** Where the plan and the land balance stand on the 960 by 600 stage. */
export const HABITAT_PLACES = {
  /** The planner in front of the control for the strip. */
  planner: { x: 52, y: 106, size: 40 },
  /** The control itself. */
  control: { x: 84, y: 96, size: 20 },
  /** The two patches, by their order in the input. */
  patches: [
    { x: 155, labelX: 55 },
    { x: 805, labelX: 705 },
  ],
  /** The middle and the size of each patch. */
  patch: { y: 300, radiusX: 100, radiusY: 62 },
  /** The road runs between the patches, from top to bottom. */
  road: { x: 462, y: 190, width: 36, height: 194 },
  /** Half of the strip's width, and the free air over and under the deck. */
  strip: { halfWidth: 13, air: 5 },
  /** Both bands have this scale: the whole region is as wide as they are. */
  band: { x: 32, width: 896, height: 12, beforeY: 492, afterY: 514 },
} as const;
