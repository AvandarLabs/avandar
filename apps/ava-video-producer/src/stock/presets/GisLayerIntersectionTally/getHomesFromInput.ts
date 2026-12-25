import { PlanarPolygon } from "../../geography/PlanarPolygon/PlanarPolygon";
import type { Input } from "./GisLayerIntersectionTally.schema";

/** A home with its answer. */
export type Home = Input["households"][number] & {
  isChosen: boolean;
  /** What it counts for: its members, or one household. */
  amount: number;
};

/**
 * Every home with whether the rule picks it, and what it adds to a total.
 * Homes on the same point are separate homes.
 */
export function getHomesFromInput({
  layers,
  households,
  operation,
  measure,
}: Readonly<Input>): Home[] {
  return households.map((household) => {
    const [isInFirst, isInSecond] = layers.map(({ polygon }) => {
      const point: [number, number] = [household.x, household.y];
      return (
        PlanarPolygon.getPointClassification({ point, polygon }) === "inside"
      );
    });
    return {
      ...household,
      isChosen: isInFirst && isInSecond === (operation === "intersection"),
      amount: measure === "members" ? household.members : 1,
    };
  });
}
