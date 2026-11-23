import type { Input } from "../DistanceBufferEnvelope.schema";

/** Stable painted fields in one source row, including the optional distance. */
export function getBufferSourceFieldIds(input: Input, index: number): string[] {
  return [
    `locations.${index}.number`,
    `locations.${index}.label`,
    ...(input.showDistances ? [`locations.${index}.distance`] : []),
  ];
}
