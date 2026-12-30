/** Where everything stands on the 960 by 600 stage. */
export const SEED_PLACES = {
  /** The lying seed. The whole harvest is `fullWidth` wide. */
  band: { y: 331, height: 16, fullWidth: 180 },
  /** The mat, the jar and the tray stand here. */
  floor: 352,
  /** Seed on its way is carried at this height, over the walls of the jar. */
  carryTop: 256,
  /** What is for use stays on the mat. `x` is where the seed starts. */
  mat: { left: 40, right: 236, x: 48 },
  /** The jar, with the kept seed a little off its left wall. */
  jar: { left: 262, right: 482, top: 290, x: 290 },
  /** The bed, and the furrow the hand draws in it from right to left. */
  bed: { left: 508, right: 708, top: 300, bottom: 362, x: 518, end: 698 },
  /** The tray for what is lost. */
  tray: { left: 728, right: 928, top: 332, x: 738 },
  /** The lid on the jar, and beside it where nothing is carried just then. */
  lid: {
    width: 220,
    height: 5,
    closed: { x: 262, y: 286 },
    openRight: { x: 492, y: 250 },
    openLeft: { x: 24, y: 250 },
  },
  /** The shoulder of the cultivator, who walks behind the places. */
  cultivator: { y: 190, size: 96, scale: 2 },
} as const;
