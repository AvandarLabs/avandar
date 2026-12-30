import { AQUIFER_PLACES } from "./aquiferPlaces.constants";
import type { Input } from "./AquiferAllocationBalance.schema";

/** How high an amount of storage stands in the tank, in stage units. */
export function getWaterHeight({
  input,
  storageM3,
}: Readonly<{ input: Input; storageM3: number }>): number {
  const { height } = AQUIFER_PLACES.tank;
  return height * (storageM3 / input.aquifer.diagramCapacityM3);
}
