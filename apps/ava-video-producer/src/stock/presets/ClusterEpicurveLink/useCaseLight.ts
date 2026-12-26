import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { CaseLink } from "./clusterScene/getCaseLinksFromInput";

/** The share of the accent a case has on the very frame it is found on. */
const FIRST_LIGHT = 0.6;
/** A found case has the whole accent this long after its cue at the latest. */
const LONGEST = 8;

/**
 * How far each case was found on a frame, by its ID: 0 before its cue, and 1
 * soon after it until the end. A pin and its block read the same number, so
 * they always change together.
 */
export function useCaseLight({
  links,
  frame,
}: Readonly<{ links: readonly CaseLink[]; frame: number }>): (
  id: string,
) => number {
  const { chip, reveal } = GraphicThemeHooks.useGraphicMotion();
  const cues = new Map(
    links.map(({ id, cue }) => {
      return [id, cue];
    }),
  );
  return (id) => {
    const cue = cues.get(id);
    return cue === undefined || frame < cue
      ? 0
      : FIRST_LIGHT +
          (1 - FIRST_LIGHT) *
            getCueProgress({
              ...{ frame, cue },
              frames: chip,
              last: cue + LONGEST,
              easing: reveal.easing,
            });
  };
}
