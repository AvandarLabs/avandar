import { propEq } from "@avandar/utils";
import type { Storyboard } from "../schema/schema";

/**
 * True when any storyboard shot or continuity beat renders product UI, so its
 * host must also wait for the product's own CSS fonts.
 */
export function hasProductShotsInStoryboard(
  plan: Readonly<Storyboard>,
): boolean {
  return plan.shots.some((shot) => {
    return (
      shot.scene === "avandar" ||
      (shot.scene === "continuity" &&
        shot.props.beats.some(propEq("content.kind", "product")))
    );
  });
}
