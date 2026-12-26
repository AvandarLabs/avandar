import { getCueProgress } from "../../../primitives/CueFadeIn/getCueProgress";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { UNDERLINE } from "../draftSchedule";
import type { PlacedPhrasePart } from "../getPhrasePositionsFromSentenceParts";
import type { ReactNode } from "react";

/** How far the line is under the words. */
const OFFSET_Y = 8;
/** What stays free before the next line, so that every phrase has its own. */
const GAP = 4;

/** The line under a phrase that becomes a card. */
export function PhraseUnderline({
  frame,
  part: { id, x, y, width },
  accent,
}: Readonly<{
  frame: number;
  part: PlacedPhrasePart;
  accent: string;
}>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const strokeWidth = useCappedStroke("default");
  const { cue, last, frames } = UNDERLINE;
  if (frame < cue) {
    return null;
  }
  const drawn =
    (width - GAP) *
    getCueProgress({
      ...{ frame, cue, last, frames: motion.scale(frames) },
      easing: motion.reveal.easing,
    });
  return (
    <SteadyShape
      shape={{ kind: "path", d: `M${x} ${y + OFFSET_Y} h${drawn}` }}
      profile={sketch.shape}
      data-phrase-underline={id}
      stroke={accent}
      strokeWidth={strokeWidth}
    />
  );
}
