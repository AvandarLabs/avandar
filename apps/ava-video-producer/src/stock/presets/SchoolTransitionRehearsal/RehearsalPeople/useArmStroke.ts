import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { PERSON_SCALE } from "../rehearsalLayout.constants";

/** The weight of an arm that takes the place of one of a person's own. */
export function useArmStroke(): number {
  return useCappedStroke("default") * 1.25 * PERSON_SCALE;
}
