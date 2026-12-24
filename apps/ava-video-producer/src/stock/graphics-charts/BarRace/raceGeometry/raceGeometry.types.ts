/** One point of the drawing, in canvas units. */
export type RacePoint = Readonly<{ x: number; y: number }>;

/** A closed shape, listed corner by corner. */
export type RaceShape = readonly RacePoint[];

/** One straight piece of a line. */
export type RaceSegment = Readonly<{ from: RacePoint; to: RacePoint }>;

/** The room a bar would fill if no other bar were near. */
export type BarBox = Readonly<{
  left: number;
  right: number;
  top: number;
  bottom: number;
}>;

/** A stretch of height that belongs to one bar, named by its position. */
export type BarRun = Readonly<{ index: number; top: number; bottom: number }>;

/** A bar's claim on the rows it covers, against the others that do. */
export type BarClaim = Readonly<{
  index: number;
  box: BarBox;
  /** 1 for a full claim, less for a bar that ended just before. */
  weight: number;
}>;
