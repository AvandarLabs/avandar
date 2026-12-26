import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";

/** The heaviest line that leaves a number in a mark or beside it free. */
const HEAVIEST = 2;

/** The weight of the marks, and of the edge of the page they hang on. */
export function useMarkStroke(): number {
  return Math.min(HEAVIEST, useCappedStroke("default"));
}
