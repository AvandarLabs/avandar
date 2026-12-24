import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";

/** The heaviest line that keeps clear of the words beside it. */
const HEAVIEST = 3;

/** The weight of outlines and lines in this scene. */
export function useSubscriptionStroke(
  weight: "hairline" | "default" | "emphasis",
): number {
  return Math.min(useCappedStroke(weight), HEAVIEST);
}
