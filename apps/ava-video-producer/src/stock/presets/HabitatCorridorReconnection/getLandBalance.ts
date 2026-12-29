import { prop } from "@avandar/utils";
import { getDecimalSum } from "../../numeric/getDecimalSum/getDecimalSum";
import { getDecimalProduct } from "./getDecimalProduct";
import type { Input } from "./HabitatCorridorReconnection.schema";

/** The areas of the region before and after the strip, in hectares. */
export type LandBalance = {
  habitatBefore: number;
  otherBefore: number;
  /** The land of the strip, which is other land before. */
  strip: number;
  habitatAfter: number;
  otherAfter: number;
};

/** One hectare in square meters, as a factor. */
const HECTARE = 0.0001;
/** Less than this share of the region is a trace of rounding. */
const TRACE = 1e-12;

/** Divides one region twice. The strip only moves land from part to part. */
export function getLandBalance({
  corridor,
  landBoundaryHa,
  patches,
}: Readonly<Input>): LandBalance {
  const areas = patches.map(prop("areaHa"));
  const strip = getDecimalProduct([corridor.lengthM, corridor.widthM, HECTARE]);
  const getRest = (habitat: number): number => {
    const rest = getDecimalSum([landBoundaryHa, -habitat]);
    return rest < landBoundaryHa * TRACE ? 0 : rest;
  };
  const habitatBefore = getDecimalSum(areas);
  const otherAfter = getRest(getDecimalSum([...areas, strip]));
  return {
    habitatBefore,
    otherBefore: getRest(habitatBefore),
    strip,
    // With nothing left of the other land, the habitat is the whole region.
    habitatAfter:
      otherAfter === 0 ? landBoundaryHa : getDecimalSum([...areas, strip]),
    otherAfter,
  };
}
