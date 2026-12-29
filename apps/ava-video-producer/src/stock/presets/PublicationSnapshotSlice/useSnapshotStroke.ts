import { useCappedStroke } from "../../primitives/useCappedStroke";

/** The heaviest outline that leaves the words of a cell their distance. */
const HEAVIEST = 2.5;

/** The weight of the outlines of cells, card and lines. */
export function useSnapshotStroke(
  weight: "hairline" | "default" | "emphasis",
): number {
  return Math.min(useCappedStroke(weight), HEAVIEST);
}
