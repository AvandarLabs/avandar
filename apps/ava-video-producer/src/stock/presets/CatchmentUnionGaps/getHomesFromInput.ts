import { PlanarPolygon } from "../../geography/PlanarPolygon/PlanarPolygon";
import type { Input } from "./CatchmentUnionGaps.schema";

/** A home and what the map says about it. */
export type Home = Input["households"][number] & {
  /** What it adds to a total. */
  amount: number;
  /** The places in the input of the areas it lies in. */
  areaIndexes: number[];
};

/** All homes in the order of the input, each with the areas around it. */
export function getHomesFromInput({
  catchments,
  households,
  measure,
}: Readonly<Input>): Home[] {
  return households.map((household) => {
    const areaIndexes = catchments.flatMap(({ polygon }, index) => {
      const place = PlanarPolygon.getPointClassification({
        point: [household.x, household.y],
        polygon,
      });
      return place === "inside" ? [index] : [];
    });
    const amount = measure === "members" ? household.members : 1;
    return { ...household, amount, areaIndexes };
  });
}
