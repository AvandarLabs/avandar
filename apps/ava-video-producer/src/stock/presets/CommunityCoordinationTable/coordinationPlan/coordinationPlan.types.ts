/** A position on the stage, in graphic units. */
export type StagePoint = Readonly<{ x: number; y: number }>;

/** The side of a line where `x * point.x + y * point.y` is below `limit`. */
export type HalfPlane = Readonly<{ x: number; y: number; limit: number }>;

/** A convex area the carried marker's center may not enter. */
export type Obstacle = readonly HalfPlane[];

/**
 * How the planning rod holds the marker. The hand's rod goes up to a bend, and
 * from there an arm reaches over to the marker. All spots are seen from the
 * marker's center, so the whole rod keeps its shape while it carries.
 */
export type RodGrip = Readonly<{
  /** Where the end of the arm touches the marker. */
  contact: StagePoint;

  /** Where the rod bends. */
  bend: StagePoint;

  /** How far the rod's foot moves sideways for each unit it comes down. */
  lean: number;
}>;

/** The way the one moving marker goes, with everything it has to pass. */
export type CoordinationPlan = Readonly<{
  /** Which team moves, as an index into the authored teams. */
  movingIndex: number;

  /** Which place the team leaves, as an index into the authored places. */
  originIndex: number;

  /** Which place the team joins, as an index into the authored places. */
  targetIndex: number;

  /** Evenly spaced marker centers from the old slot to the reserved one. */
  carryPath: readonly StagePoint[];

  /** How the handler's rod holds the marker along the whole path. */
  grip: RodGrip;

  /** Where each place's letter stands, in the order of the places. */
  letterPoints: readonly StagePoint[];
}>;
