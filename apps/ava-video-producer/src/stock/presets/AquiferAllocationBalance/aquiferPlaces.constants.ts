/** Where the tank, the ports and the request stand on the 960 by 600 stage. */
export const AQUIFER_PLACES = {
  /** The inner side of the tank. A full one is `height` high. */
  tank: { left: 300, right: 700, bottom: 380, height: 150 },
  /** What is known about the storage, over the tank. */
  readouts: {
    initial: { x: 306, width: 178, pointerX: 312 },
    final: { x: 506, width: 186, pointerX: 512 },
    labelY: 104,
    labelBottom: 149,
    amountY: 174,
    /** The pointers set out here, under the amounts. */
    pointerY: 202,
  },
  /** The pane for the request, which holds no water. */
  request: { x: 32, y: 410, width: 896, height: 162 },
  /** The request as a column: approved up to the knob, refused over it. */
  column: { x: 84, top: 492, bottom: 554, width: 24 },
  /** The planner beside the column. */
  planner: { x: 152, y: 514, size: 48 },
} as const;
