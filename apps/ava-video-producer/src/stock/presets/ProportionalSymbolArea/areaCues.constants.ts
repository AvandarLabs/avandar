/** The frames on which the symbols take shape. No theme moves them. */
export const AREA_CUES = {
  /** Sites, their unit tiles, their names and the key appear. */
  sites: 12,
  /** Every site and every tile stands. */
  sitesStand: 46,
  /** The outline of each circle appears. */
  outlines: 47,
  /** The first unit of every site moves into its circle. */
  firstUnit: 50,
  /** The last unit of the largest site is in its circle. */
  unitsIn: 77,
  /** The parts of each circle become one disc. */
  discs: 78,
  /** The value appears in its disc. */
  values: 92,
  /** Each site is one full disc with its value. */
  valuesStand: 105,
  /** The two areas are compared. */
  areaRatio: 106,
  /** Two lines grow to the length of the two radiuses. */
  radiusLines: 112,
  /** Both lines have their length, and the radiuses are compared. */
  radiusRatio: 124,
  /** Everything stands until the loop fades. */
  settled: 132,
} as const;
