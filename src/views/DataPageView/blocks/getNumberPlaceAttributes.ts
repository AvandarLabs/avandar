import type { NumberPlace } from "$/models/DataPage/reader/getNumberPlaces/getNumberPlaces";

/** Shared layout attributes for number gadgets when a row stacks. */
export function getNumberPlaceAttributes(place: NumberPlace | undefined): {
  "data-number-place"?: NumberPlace["side"];
  "data-first-line"?: "";
} {
  return {
    "data-number-place": place?.side,
    "data-first-line": place?.isOnFirstLine ? "" : undefined,
  };
}
