import { SAVED_PAGE_BOUNDS } from "./DocumentPageGeometry.constants";
import type { Input } from "./DocumentRegionDriftCheck.schema";
import type { Box } from "./driftLayout.constants";

/** Below this extent a region is hard to find on its page. */
const TINY = 24;

/** The saved region from the top left corner of whatever page it is on. */
export function getRegionFromInput({
  saved: {
    box: [left, top, right, bottom],
  },
}: Readonly<Input>): Box & {
  /** Whether it takes a line to be found. */
  isTiny: boolean;
} {
  const across = SAVED_PAGE_BOUNDS.width / 100;
  const down = SAVED_PAGE_BOUNDS.height / 100;
  const [width, height] = [(right - left) * across, (bottom - top) * down];
  return {
    ...{ x: left * across, y: top * down, width, height },
    isTiny: Math.max(width, height) < TINY,
  };
}
