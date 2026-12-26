import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";

/** The heaviest line for which chips that lie on each other have room. */
const HEAVIEST = 1.5;

/** The theme's thinnest line, as heavy as the narrow gaps in a column allow. */
export function useFineStroke(): number {
  return Math.min(useCappedStroke("hairline"), HEAVIEST);
}
