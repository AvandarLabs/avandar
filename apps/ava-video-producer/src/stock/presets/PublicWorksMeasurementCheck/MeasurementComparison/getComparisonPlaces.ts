import type { Measurement } from "../useMeasurement";

/** The least width of the bracket, so that nearly equal ends can be told. */
const LEAST_WIDTH = 24;

/** Where the bracket and the numbers beside it are, from left to right. */
export type ComparisonPlaces = {
  /** The bracket's ends. They stand apart even where the marks do not. */
  left: number;
  right: number;
  middle: number;
  /** Whether the observed end is the left one, or the same as the other. */
  isObservedLeft: boolean;
};

/**
 * Every number stands outside the bracket, on the side of its own end. Only
 * the bracket and the numbers make room when the ends are close together: the
 * marks keep the places that were measured.
 */
export function getComparisonPlaces({
  observedX,
  promisedX,
}: Pick<Measurement, "observedX" | "promisedX">): ComparisonPlaces {
  const middle = (observedX + promisedX) / 2;
  const reach =
    observedX === promisedX
      ? 0
      : Math.max(LEAST_WIDTH, Math.abs(observedX - promisedX)) / 2;
  return {
    left: middle - reach,
    right: middle + reach,
    middle,
    isObservedLeft: observedX <= promisedX,
  };
}
