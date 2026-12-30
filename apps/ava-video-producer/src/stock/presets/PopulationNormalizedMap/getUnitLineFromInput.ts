import type { Input } from "./PopulationNormalizedMap.schema";

/**
 * What a rate is given for, such as "per 100 residents". The scale and the
 * fraction key paint this same line, so the base never stands on its own.
 */
export function getUnitLineFromInput({ copy, rateBase }: Input): string {
  return `${copy.per} ${rateBase} ${copy.population}`;
}
