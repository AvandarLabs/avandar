import type { Home } from "./getHomesFromInput";

/** The first home that lies in more than one area, if there is one. */
export function getWitnessFromHomes(homes: readonly Home[]): Home | undefined {
  return homes.find(({ areaIndexes }) => {
    return areaIndexes.length > 1;
  });
}
