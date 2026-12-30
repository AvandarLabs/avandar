import { useCargoLine } from "./useCargoLine";

/**
 * From the edge of a parcel to the middle of a line that holds it, so that the
 * line lies right on the outline of the parcel however wide the theme draws
 * them.
 */
export function useParcelContact(): number {
  return (useCargoLine("parcel") + useCargoLine("equipment")) / 2;
}
