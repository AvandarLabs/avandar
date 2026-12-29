/** Where learners and desks stand on the 960 by 600 stage. */
export const FRACTION_PLACES = {
  /** The middle of the materials at the learners' own desks. */
  desks: { y: 330, x: { 2: [270, 690], 3: [180, 480, 780] } },
  /** The same at the shared table, where the desks touch. */
  shared: { y: 360, x: { 2: [360, 600], 3: [240, 480, 720] } },
  /** Paper and board are this large, and so is the row of counters. */
  material: { width: 192, height: 48 },
  /** A desk around the middle of its material. */
  desk: { halfWidth: 120, top: 58, legX: 112, foot: 79 },
  /** The learners stand behind their desks, beside their first part. */
  learner: { beside: 40, over: 68, size: 64 },
} as const;
