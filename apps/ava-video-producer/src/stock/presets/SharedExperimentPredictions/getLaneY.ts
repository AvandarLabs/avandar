import { EXPERIMENT_PLACES } from "./experimentPlaces.constants";

/** The middle of a learner's lane. */
export function getLaneY(index: number): number {
  const { first, step } = EXPERIMENT_PLACES.lanes;
  return first + index * step;
}
