import { normalizeFiniteRange } from "../../numeric/normalizeFiniteRange/normalizeFiniteRange";
import { RULER } from "./rehearsalLayout.constants";

/** Where a value stands on a ruler from `min` to `max`. */
export function getRulerXFromValue(
  range: Readonly<{ value: number; min: number; max: number }>,
): number {
  return RULER.left + (RULER.right - RULER.left) * normalizeFiniteRange(range);
}
