import { CATCHMENT_CUES } from "./catchmentCues.constants";
import type { Home } from "./getHomesFromInput";

/** What a frame says about a home. */
export type HomeMark = "covered" | "outside" | undefined;

/** Homes inside are marked first and homes outside after them. */
export function getMarkFromHome({
  home,
  frame,
}: Readonly<{ home: Home; frame: number }>): HomeMark {
  if (home.areaIndexes.length > 0) {
    return frame >= CATCHMENT_CUES.covered ? "covered" : undefined;
  }
  return frame >= CATCHMENT_CUES.outside ? "outside" : undefined;
}
